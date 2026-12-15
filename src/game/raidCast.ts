/** What the raided characters say (docs/milestones/M5b.md §1). Pure; their looks are in ui/raidFace.ts. */
import type { RunningRaidView } from "../core/raid";
import { isJackpot } from "./raidTexts";

/** What has just happened to them. */
export type RaidMoment = "hello" | "again" | "empty" | "found" | "jackpot" | "alarm" | "robbed" | "nothing";

interface Lines {
  hello: string;
  found: string;
  jackpot: string;
  alarm: string;
  robbed: string;
}

const CAST: Record<string, Lines> = {
  rex: { hello: "My safes are rusty, but tough!", found: "Hey, that was for new tires!", jackpot: "Not my retirement money!", alarm: "Haha! Wrong door!", robbed: "I'll oil those locks. Tomorrow." },
  bolt: { hello: "Screwed shut. Good luck!", found: "That one was loose...", jackpot: "My bolt collection fund!", alarm: "Tight as it should be!", robbed: "I need bigger bolts." },
  wrench: { hello: "Hands off my tools!", found: "That was for a new toolbox!", jackpot: "Put. That. Back.", alarm: "I built that alarm myself!", robbed: "I'll fix this. I fix everything." },
  diesel: { hello: "A visitor? How charming.", found: "Pocket change, my friend.", jackpot: "My yacht! My poor yacht!", alarm: "Guards! Ah, splendid.", robbed: "This never happened." },
  piston: { hello: "Up, down, up, down... who's there?", found: "You broke my rhythm!", jackpot: "I'm losing pressure!", alarm: "Full steam! Run!", robbed: "Pfffff..." },
  chrome: { hello: "Don't leave fingerprints.", found: "That needs polishing now.", jackpot: "My shiniest treasure!", alarm: "Caught. In my reflection!", robbed: "How very dull of you." },
  rita: { hello: "Ten seconds, then I'm back!", found: "Houston, we have a thief!", jackpot: "That was my fuel money!", alarm: "And... liftoff! Bye!", robbed: "Mission failed." },
  countdown: { hello: "Five, four, three...", found: "Two and a half...", jackpot: "Stop the count! Stop it!", alarm: "Zero! Right on time!", robbed: "I lost count." },
  magnet: { hello: "I feel metal in your pockets.", found: "Come back, little coins!", jackpot: "It's not sticking!", alarm: "Stuck on you, thief!", robbed: "Wrong pole. Again." },
  luna: { hello: "Round and round I go...", found: "Wait, I'll be back in 90 minutes!", jackpot: "From up here I saw that!", alarm: "Perfect timing. Surprise!", robbed: "I'll get you next orbit." },
  zorp: { hello: "Greetings, small thief.", found: "Zorp counted that one.", jackpot: "Zorp is not amused!", alarm: "Zorp invented this alarm!", robbed: "Zorp will remember. Maybe." },
  quasar: { hello: "Kneel, or at least knock.", found: "A queen has plenty.", jackpot: "The crown jewels?!", alarm: "Off with your engine!", robbed: "Bring me a bigger safe." },
};

/** A newer save can name a character this version doesn't know. */
const ANYONE: Lines = { hello: "Who's there?", found: "Hey, that's mine!", jackpot: "No, not that one!", alarm: "Got you!", robbed: "I'll be ready next time." };

export function speech(targetId: string, moment: RaidMoment): string {
  // Revenge: the raider who came to the player's garage is surprised to see them (defending.md §5.2).
  if (moment === "again") return "You again?!";
  if (moment === "empty") return "Haha, empty!";
  if (moment === "nothing") return "Come again soon!";
  return (Object.hasOwn(CAST, targetId) ? CAST[targetId]! : ANYONE)[moment];
}

/** How the character feels during a raid: it follows from what is open, so a raid that was left looks the same again. */
export function runningMoment(raid: RunningRaidView, best: number): RaidMoment {
  if (!raid.canStop) return raid.kind === "revenge" ? "again" : "hello";
  if (raid.safes.some((s) => s !== null && isJackpot(s.safe, best))) return "jackpot";
  // A shield is loot too (QA M6 §2.2): the raider doesn't laugh at it.
  return raid.coins > 0 || raid.energy > 0 || raid.shields > 0 ? "found" : "empty";
}
