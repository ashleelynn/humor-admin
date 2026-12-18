// Sample values for the step editor's preview. Picking one from a placeholder chip's dropdown fills
// "What Claude gets" with it, so you can read a step the way Claude will. Nothing here is saved:
// real drops still fill placeholders from the booth (theme of the day, the guest's context, the Terms
// and Examples pages).

export type Sample = { label: string; value: string };

// Placeholders whose step is skipped when the value is empty (same list as lib/prompt-template.ts).
export const OPTIONAL_PLACEHOLDERS = ["context", "terms", "examples"];

export const SAMPLE_VALUES: Record<string, Sample[]> = {
  count: [
    { label: "1", value: "1" },
    { label: "3 (what the booth uses)", value: "3" },
    { label: "5", value: "5" },
  ],
  moods: [
    { label: "All five moods", value: "petty, cringe, unhinged, wholesome, food-crime" },
    { label: "Petty and unhinged", value: "petty, unhinged" },
    { label: "Wholesome and food crime", value: "wholesome, food-crime" },
    { label: "Cringe only", value: "cringe" },
  ],
  theme: [
    "Bodega cats",
    "Butler at 2am",
    "Dining hall crimes",
    "The 1 train at rush hour",
    "Low Steps on the first warm day",
    "Finals week",
    "Halal cart after midnight",
    "Housing lottery season",
    "Riverside Park at sunset",
    "Pigeons with ambition",
    "Your Morningside Heights rent",
    "Your coffee order",
  ].map((t) => ({ label: t, value: t })),
  context: [
    "my roommate's cat judging me from the fridge",
    "the Ferris Booth line at noon on a Monday",
    "someone asleep on a desk in Butler 209",
    "a rat carrying a whole bagel on the 116th St platform",
    "my Lit Hum reading at 3am, still unopened",
    "the Hungarian Pastry Shop line in the rain",
    "a pigeon on the Low Steps that will not move",
    "the bodega guy already knows my order",
  ].map((c) => ({ label: c, value: c })),
  terms: [
    {
      label: "Columbia campus words",
      value: [
        "- Butler: the main library, open 24 hours during finals",
        "- Low Steps: the big steps on College Walk where everyone sits",
        "- JJ's Place: late-night dining under John Jay",
        "- Ferris: Ferris Booth Commons, the dining hall in Lerner",
        "- CC: Contemporary Civilization, the Core class with all the reading",
        "- Lit Hum: Literature Humanities, the other Core class",
      ].join("\n"),
    },
    {
      label: "NYC city words",
      value: [
        "- bodega: the corner store, usually with a cat",
        "- the 1 train: the subway line that stops at 116th St",
        "- halal cart: late-night street food on the corner",
        "- MTA: the subway and bus system, always delayed",
        "- Morningside Heights: the neighborhood around campus",
        "- Riverside Park: the park along the Hudson, two blocks west",
      ].join("\n"),
    },
  ],
  examples: [
    {
      label: "Campus voice",
      value: [
        "Butler at 2am is a lifestyle, not a location.",
        "JJ's mozzarella sticks are my emotional support group.",
        "The Low Steps have seen more breakups than my group chat.",
      ].join("\n"),
    },
    {
      label: "City voice",
      value: [
        "This bodega cat has more job security than me.",
        "The 1 train smells like a decision I didn't make.",
        "Morningside rent is my villain origin story.",
      ].join("\n"),
    },
  ],
};
