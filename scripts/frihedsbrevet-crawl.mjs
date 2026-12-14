import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { isValidFriMadsArticleSidecar } from "./update-fri-mads-article-sidecar.mjs";

export function latestCrawlSlot(now) {
  const local = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Copenhagen", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  });
  const [day, time] = local.format(now).split(" ");
  const slot = ["17:30", "11:30", "05:30"].find((start) => time >= start);
  if (slot) return day + "-" + slot.replace(":", "");
  const yesterday = new Date(day + "T00:00:00Z");
  yesterday.setUTCDate(yesterday.getUTCDate() - 1);
  return yesterday.toISOString().slice(0, 10) + "-1730";
}

export function archiveCursor(sidecar) {
  if (!isValidFriMadsArticleSidecar(sidecar)) throw new Error("Invalid Fri Mads archive");
  return sidecar.items[0].releaseNumber;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const archive = JSON.parse(await readFile(new URL("../data/fri-mads-articles.json", import.meta.url), "utf8"));
  console.log("slot=" + latestCrawlSlot(new Date()));
  console.log("cursor=" + archiveCursor(archive));
}
