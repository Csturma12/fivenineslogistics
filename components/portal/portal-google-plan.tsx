"use client"

import dynamic from "next/dynamic"
import { useEffect, useRef, useState } from "react"
import { loadGoogleMaps, MAP_ID, MAPS_KEY } from "@/lib/google-maps-loader"
import type { PlanCity, PlanLane } from "./portal-lane-plan"

const FallbackMap = dynamic(() => import("./portal-plan-surface"), { ssr: false })
const namespace = "http://www.w3.org/2000/svg"
type Props = {
  lanes: PlanLane[]
  cities: PlanCity[]
  onLane: (lane: PlanLane) => void
  role?: "carrier" | "customer"
}
type Point = { x: number; y: number }
type Project = (position: PlanCity["position"]) => Point

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attributes: Record<string, string | number> = {}) {
  const element = document.createElementNS(namespace, tag)
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value))
  return element
}

function title(element: SVGElement, text: string) {
  const label = svg("title")
  label.textContent = text
  element.appendChild(label)
  element.setAttribute("aria-label", text)
}

export default function PortalGooglePlan(props: Props) {
  const { lanes, cities, onLane, role = "customer" } = props
  const container = useRef<HTMLDivElement>(null)
  // The shared browser loader uses the runtime Maps JavaScript SDK.
  const [map, setMap] = useState<any>(null)
  const [failed, setFailed] = useState(!MAPS_KEY)
  const [hoverLabel, setHoverLabel] = useState<string | null>(null)
  const previousBounds = useRef("")
  useEffect(() => {
    if (!MAPS_KEY) return
    let active = true
    const authFailure = () => { if (active) setFailed(true) }
    window.gm_authFailure = authFailure
    loadGoogleMaps(MAPS_KEY).then(({ maps }) => {
      if (!active || !container.current) return
      setMap(new maps.Map(container.current, {
        mapId: MAP_ID, colorScheme: "DARK", center: { lat: 38.5, lng: -96 }, zoom: 4,
        minZoom: 3, maxZoom: 12, disableDefaultUI: true, zoomControl: true,
        gestureHandling: "cooperative", clickableIcons: false, tilt: 0, heading: 0,
      }))
    }).catch(authFailure)
    return () => {
      active = false
      if (window.gm_authFailure === authFailure) delete window.gm_authFailure
    }
  }, [])

  useEffect(() => {
    if (!map || failed) return
    const maps = window.google.maps
    const root = svg("svg", { width: 1, height: 1, "aria-label": "Five Nines mapped freight" })
    Object.assign(root.style, { position: "absolute", left: "0", top: "0", overflow: "visible", pointerEvents: "none" })
    const draws: ((project: Project) => void)[] = []
    for (const lane of [...lanes].sort((a, b) => Number(a.matched) - Number(b.matched) || a.count - b.count)) {
      const { from, to } = lane
      if (!from || !to) continue
      const local = from.lat === to.lat && from.lng === to.lng
      const path = svg("path", { fill: "none", stroke: lane.matched ? "#4ade80" : lane.count > 1 ? "#2dd4bf" : "#8897ab",
        "stroke-width": Math.min(7, 1.25 + Math.sqrt(lane.count) * 1.1), opacity: 0.85 })
      if (lane.matched) path.setAttribute("stroke-dasharray", "6 5")
      const hit = svg("path", { role: "button", tabindex: 0, fill: "none", stroke: "transparent", "stroke-width": 14 })
      hit.style.pointerEvents = "stroke"
      hit.style.cursor = "pointer"
      const actionLabel = lane.matched ? "Nearby match" : role === "carrier" ? "Booked corridor" : "Request capacity"
      const label = `${lane.origin} → ${lane.destination} · ${lane.count} ${lane.count === 1 ? "pickup" : "pickups"} · ${actionLabel} on ${lane.pickupDate}`
      title(hit, label)
      const highlight = (on: boolean) => path.setAttribute("opacity", on ? "1" : "0.85")
      hit.onfocus = hit.onmouseenter = () => {
        highlight(true)
        hit.setAttribute("stroke", "#ffffff55")
        setHoverLabel(label)
      }
      hit.onblur = hit.onmouseleave = () => {
        highlight(false)
        hit.setAttribute("stroke", "transparent")
        setHoverLabel((current) => (current === label ? null : current))
      }
      hit.onclick = e => { e.stopPropagation(); onLane(lane) }
      hit.onkeydown = e => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onLane(lane) }
      }
      maps.OverlayView.preventMapHitsFrom(hit)
      root.append(path, hit)
      draws.push(project => {
        const a = project(from), b = project(to)
        const d = local ? `M ${a.x - 20} ${a.y} a 20 20 0 1 0 40 0 a 20 20 0 1 0 -40 0` : `M ${a.x} ${a.y} L ${b.x} ${b.y}`
        path.setAttribute("d", d)
        hit.setAttribute("d", d)
      })
    }
    for (const city of cities) {
      const group = svg("g", { "pointer-events": "visiblePainted" })
      const facts = [
        city.pickups && `${city.pickups} ${city.pickups === 1 ? "pickup" : "pickups"}`,
        city.deliveries && `${city.deliveries} ${city.deliveries === 1 ? "delivery" : "deliveries"}`,
        city.trucks && `${city.trucks} ${city.trucks === 1 ? "truck" : "trucks"} getting empty`,
      ].filter(Boolean)
      const label = [city.label, ...facts].join(" · ")
      title(group, label)
      group.onmouseenter = () => setHoverLabel(label)
      group.onmouseleave = () => setHoverLabel((current) => (current === label ? null : current))
      const radius = Math.min(11, 3.5 + Math.sqrt(city.pickups) * 1.4)
      if (city.trucks) group.append(svg("circle", { r: Math.max(8, radius + 4), fill: "none", stroke: "#a78bfa", "stroke-width": 2 }))
      if (city.pickups) group.append(svg("circle", { r: radius, fill: "#fbbf24", stroke: "#0b1220" }))
      if (city.deliveries) group.append(svg("circle", { r: city.pickups ? 3 : 4.5, fill: "#22d3ee", stroke: "#0b1220" }))
      root.append(group)
      draws.push(project => {
        const { x, y } = project(city.position)
        group.setAttribute("transform", `translate(${x}, ${y})`)
      })
    }
    const overlay = new maps.OverlayView()
    overlay.onAdd = () => overlay.getPanes().overlayMouseTarget.appendChild(root)
    overlay.draw = () => {
      const projection = overlay.getProjection()
      const project: Project = position => projection.fromLatLngToDivPixel(new maps.LatLng(position))
      for (const draw of draws) draw(project)
    }
    overlay.onRemove = () => root.remove()
    overlay.setMap(map)
    const bounds = new maps.LatLngBounds()
    for (const city of cities) bounds.extend(city.position)
    if (!bounds.isEmpty() && previousBounds.current !== bounds.toUrlValue()) {
      previousBounds.current = bounds.toUrlValue()
      map.fitBounds(bounds, 38)
    }
    return () => {
      setHoverLabel(null)
      overlay.setMap(null)
    }
  }, [map, failed, lanes, cities, onLane, role])

  if (failed) return <FallbackMap lanes={lanes} cities={cities} onLane={onLane} />
  return (
    <>
      <div ref={container} className="absolute inset-0 bg-[#0f172a]" role="region" aria-label="Five Nines Lane Plan Google map" />
      {hoverLabel ? (
        <div
          aria-live="polite"
          className="pointer-events-none absolute bottom-3 left-3 right-14 z-10 max-w-xl rounded-lg border border-slate-600/80 bg-[#0b1220]/95 px-3 py-2 text-xs font-medium text-slate-100 shadow-lg backdrop-blur-xs"
        >
          {hoverLabel}
        </div>
      ) : null}
    </>
  )
}
