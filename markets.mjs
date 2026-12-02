export const markets = [
  { id: "winner", title: "Who wins?", chartLabel: "Winner", options: ["Adam", "Xavier"], icon: "flag" },
  { id: "total", title: "Combined boneless wings", chartLabel: "Combined wings", opening: 53.5, movement: 4, icon: "wings" },
  { id: "adam", title: "Adam’s boneless wings", chartLabel: "Adam’s wings", opening: 26.5, movement: 3, icon: "wings" },
  { id: "xavier", title: "Xavier’s boneless wings", chartLabel: "Xavier’s wings", opening: 26.5, movement: 3, icon: "wings" },
  { id: "ranch", title: "Ranch cups used", chartLabel: "Ranch cups", opening: 5.5, movement: 3, icon: "ranch" },
  { id: "water", title: "Waters drunk", chartLabel: "Waters", opening: 5.5, movement: 3, icon: "water" },
  { id: "breaks", title: "Bathroom breaks", chartLabel: "Bathroom breaks", opening: 1.5, movement: 2, icon: "breaks" },
];

export const sideNames = (market) => market.options ?? ["Over", "Under"];

export function crowdLine(market, first, second) {
  if (market.opening === undefined) return null;
  const net = first - second;
  const change = Math.sign(net) * Math.round(market.movement * Math.abs(net) / (first + second + 4));
  return Math.max(0.5, market.opening + change);
}
