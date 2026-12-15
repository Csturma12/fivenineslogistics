"use client"

import { useEffect, useRef, useState } from "react"
import * as L from "leaflet"
import "leaflet/dist/leaflet.css"
import styles from "./portal-plan-surface.module.css"
import type { PlanCity, PlanLane } from "./portal-lane-plan"

const colors = { pickup: "#fbbf24", delivery: "#22d3ee", truck: "#a78bfa", match: "#4ade80", lane: "#2dd4bf" }
const tooltip = (text: string) => {
  const label = document.createElement("span")
  label.textContent = text
  return label
}

export default function PortalPlanSurface({ lanes, cities, onLane }: {
  lanes: PlanLane[]; cities: PlanCity[]; onLane: (lane: PlanLane) => void
}) {
  const container = useRef<HTMLDivElement>(null)
  const [map, setMap] = useState<L.Map | null>(null)
  const [tileError, setTileError] = useState(false)
  const previousExtent = useRef("")
  useEffect(() => {
    if (!container.current) return
    const instance = L.map(container.current, { center: [38.5, -96], zoom: 4, minZoom: 3, maxZoom: 12, scrollWheelZoom: false })
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).on("tileerror", () => setTileError(true)).on("tileload", () => setTileError(false)).addTo(instance)
    const resize = new ResizeObserver(() => instance.invalidateSize({ animate: false }))
    resize.observe(container.current)
    setMap(instance)
    return () => {
      resize.disconnect()
      instance.remove()
      previousExtent.current = ""
    }
  }, [])

  useEffect(() => {
    if (!map) return
    const features = L.layerGroup().addTo(map)
    for (const lane of [...lanes].sort((a, b) => Number(a.matched) - Number(b.matched) || a.count - b.count)) {
      if (!lane.from || !lane.to) continue
      const local = lane.from.lat === lane.to.lat && lane.from.lng === lane.to.lng
      const points = [lane.from, lane.to]
      const draw = (style: L.PathOptions) => (local
        ? L.circleMarker(lane.from!, { ...style, radius: 20, fill: false })
        : L.polyline(points, style)).addTo(features)
      const weight = Math.min(7, 1.25 + Math.sqrt(lane.count) * 1.1)
      draw({ color: lane.matched ? colors.match : lane.count > 1 ? colors.lane : "#8897ab", weight, opacity: 0.88,
        dashArray: lane.matched ? "6 5" : undefined, interactive: false })
      const hit = draw({ color: "transparent", weight: Math.max(12, weight + 5), bubblingMouseEvents: false })
      const label = `${lane.origin} → ${lane.destination} · ${lane.count} ${lane.count === 1 ? "pickup" : "pickups"} · ${lane.matched ? "Nearby match" : "Request capacity"} on ${lane.pickupDate}`
      hit.bindTooltip(tooltip(label), { sticky: true }).on("click", () => onLane(lane))
      const element = hit.getElement()
      if (element) {
        element.setAttribute("role", "button")
        element.setAttribute("tabindex", "0")
        element.setAttribute("aria-label", label)
        element.addEventListener("keydown", event => {
          const key = (event as KeyboardEvent).key
          if (key === "Enter" || key === " ") { event.preventDefault(); onLane(lane) }
        })
      }
    }
    for (const city of cities) {
      const facts = [city.pickups && `${city.pickups} pickups`, city.deliveries && `${city.deliveries} deliveries`,
        city.trucks && `${city.trucks} trucks getting empty`].filter(Boolean).join(" · ")
      const label = `${city.label} · ${facts}`
      const dot = (radius: number, color: string, ring = false) => {
        const point = L.circleMarker(city.position, { radius, color: ring ? color : "#0b1220", weight: ring ? 2 : 1,
          fill: !ring, fillColor: color, fillOpacity: 0.96, bubblingMouseEvents: false })
        point.addTo(features).bindTooltip(tooltip(label))
        point.getElement()?.setAttribute("aria-label", label)
      }
      // Concentric symbols keep each role visible when a city is both a pickup and a delivery.
      const radius = Math.min(11, 4 + Math.sqrt(city.pickups) * 1.4)
      if (city.trucks) dot(Math.max(8, radius + 4), colors.truck, true)
      if (city.pickups) dot(radius, colors.pickup)
      if (city.deliveries) dot(city.pickups ? 3 : 4.5, colors.delivery)
    }
    const bounds = L.latLngBounds(cities.map(c => c.position))
    const extent = bounds.isValid() ? bounds.toBBoxString() : ""
    if (extent && extent !== previousExtent.current) map.fitBounds(bounds, { padding: [28, 28], maxZoom: 7, animate: false })
    previousExtent.current = extent
    return () => { features.remove() }
  }, [map, lanes, cities, onLane])
  return <>
    <div ref={container} className={styles.surface} aria-label="Five Nines Lane Plan map" />
    {tileError && <p role="status" className="pointer-events-none absolute bottom-7 left-3 z-[600] rounded bg-slate-900 px-2 py-1 text-xs">Street tiles are temporarily unavailable.</p>}
  </>
}
