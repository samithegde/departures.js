export type AirportId = "YYZ" | "ATL" | "LHR";
export interface Airport {
  id: AirportId;
  name: string;
  city: string;
  country: string;
  terminal: string;
  area: string;
  airline: string;
  roofHeight: number;
  roofEdge: number;
  signColor: string;
  signText: string;
  airlineColor: string;
  description: string;
  website: string;
  architecture: string;
}
export const AIRPORTS: Airport[] = [
  { id: "YYZ", name: "Toronto Pearson", city: "Toronto", country: "Canada", terminal: "Terminal 1", area: "Departures · Level 3 check-in", airline: "AIR CANADA", roofHeight: 18, roofEdge: 7, signColor: "#18473c", signText: "#ffffff", airlineColor: "#183a37", description: "A light-filled departure hall, beneath the sweeping steel arches of Pearson’s Terminal 1.", website: "https://www.torontopearson.com/en/at-the-airport/terminal-maps", architecture: "61-metre clear-span arches · Radial skylights · Glass curtain walls" },
  { id: "ATL", name: "Hartsfield–Jackson", city: "Atlanta", country: "United States", terminal: "Domestic Terminal", area: "Departures · South check-in & atrium", airline: "DELTA", roofHeight: 12, roofEdge: 10, signColor: "#16364e", signText: "#ffffff", airlineColor: "#122d4a", description: "Explore Atlanta’s domestic departure hall, with a broad skylit atrium and Delta check-in islands.", website: "https://www.atl.com/maps/", architecture: "Circular atrium skylight · Steel roof grid · North and south terminal layout" },
  { id: "LHR", name: "London Heathrow", city: "London", country: "United Kingdom", terminal: "Terminal 5", area: "Departures · Level 3", airline: "BRITISH AIRWAYS", roofHeight: 22, roofEdge: 14, signColor: "#f1c837", signText: "#1b242b", airlineColor: "#17304f", description: "An expansive, glass-walled departure hall beneath Heathrow Terminal 5’s curved floating roof.", website: "https://www.heathrow.com/at-the-airport/terminal-guides/terminal-5-guide", architecture: "Floating curved roof · Perimeter steel supports · Yellow wayfinding" },
];
export const STOPS = ["The departure hall", "Check-in islands", "Security approach", "Terminal overview"] as const;