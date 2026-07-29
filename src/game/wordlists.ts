/* Adjectives & nouns for prompt generation */

export const adjectives = [
  "spiky",
  "floating",
  "loud",
  "tiny",
  "melting",
  "striped",
  "broken",
  "glowing",
  "sleepy",
  "twisted",
  "hollow",
  "fuzzy",
  "angry",
  "dancing",
  "crooked",
  "wet",
  "rusty",
  "shy",
  "enormous",
  "cracked",
  "jittery",
  "transparent",
  "bumpy",
  "lonely",
  "smoky",
  "sharp",
  "soft",
  "wild",
  "frozen",
  "wrinkled",
];

export const nouns = [
  "lion",
  "cube",
  "skyscraper",
  "teapot",
  "bicycle",
  "mushroom",
  "octopus",
  "ladder",
  "cloud",
  "boot",
  "cactus",
  "violin",
  "sandwich",
  "robot",
  "umbrella",
  "whale",
  "chair",
  "volcano",
  "penguin",
  "key",
  "castle",
  "spider",
  "lighthouse",
  "donut",
  "train",
  "mirror",
  "dragon",
  "tree",
  "hat",
  "moon",
  "unicorn"
];

export function pickPrompt(): string {
  const adj = adjectives[Math.floor(Math.random() * adjectives.length)];
  const noun = nouns[Math.floor(Math.random() * nouns.length)];
  return `${adj} ${noun}`;
}
