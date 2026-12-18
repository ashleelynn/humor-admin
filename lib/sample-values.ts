// Sample values for the step editor's preview. Picking one from a placeholder chip's dropdown fills
// "What Claude gets" with it, so you can read a step the way Claude will. Nothing here is saved:
// real drops still fill placeholders from the booth (theme of the day, the guest's context, the Terms
// page and the saved examples). {{terms}} has no samples here: its dropdown lists the words on the Terms page.

// group puts a small heading over related options in the dropdown (Campus, City, Transplant).
export type Sample = { label: string; value: string; group?: string };

// Placeholders admins can't preview with other values, and why. Babble always writes 3 captions
// (there is no {{count}} placeholder any more), each in a different mood, and the guest picks one.
export const FIXED_NOTES: Record<string, string> = {
  moods:
    "Always all five moods. Claude gives the 3 captions different moods, and the guest picks which one goes on the wall, so the mood is up to them.",
};

// Placeholders whose step is skipped when the value is empty (same list as lib/prompt-template.ts).
export const OPTIONAL_PLACEHOLDERS = ["context", "terms", "examples"];

export const SAMPLE_VALUES: Record<string, Sample[]> = {
  theme: [
    { group: "Campus", label: "Butler at 2am", value: "Butler at 2am" },
    { group: "Campus", label: "Dining hall crimes", value: "Dining hall crimes" },
    { group: "Campus", label: "Low Steps on the first warm day", value: "Low Steps on the first warm day" },
    { group: "Campus", label: "Finals week", value: "Finals week" },
    { group: "Campus", label: "Housing lottery season", value: "Housing lottery season" },
    { group: "City", label: "Bodega cats", value: "Bodega cats" },
    { group: "City", label: "The 1 train at rush hour", value: "The 1 train at rush hour" },
    { group: "City", label: "Halal cart after midnight", value: "Halal cart after midnight" },
    { group: "City", label: "Riverside Park at sunset", value: "Riverside Park at sunset" },
    { group: "City", label: "Pigeons with ambition", value: "Pigeons with ambition" },
    { group: "City", label: "Your Morningside Heights rent", value: "Your Morningside Heights rent" },
    { group: "City", label: "Your coffee order", value: "Your coffee order" },
    { group: "Transplant", label: "Your first New York winter", value: "Your first New York winter" },
    { group: "Transplant", label: "Things that cost $18 here", value: "Things that cost $18 here" },
    { group: "Transplant", label: "Learning the subway", value: "Learning the subway" },
    { group: "Transplant", label: "Calling home", value: "Calling home" },
    { group: "Transplant", label: "Your first bodega order", value: "Your first bodega order" },
    { group: "Transplant", label: "What you miss from home", value: "What you miss from home" },
    { group: "Transplant", label: "Walking everywhere now", value: "Walking everywhere now" },
  ],
  context: [
    { group: "Campus", label: "the Ferris Booth line at noon on a Monday", value: "the Ferris Booth line at noon on a Monday" },
    { group: "Campus", label: "someone asleep on a desk in Butler 209", value: "someone asleep on a desk in Butler 209" },
    { group: "Campus", label: "my Lit Hum reading at 3am, still unopened", value: "my Lit Hum reading at 3am, still unopened" },
    { group: "Campus", label: "a pigeon on the Low Steps that will not move", value: "a pigeon on the Low Steps that will not move" },
    { group: "City", label: "my roommate's cat judging me from the fridge", value: "my roommate's cat judging me from the fridge" },
    { group: "City", label: "a rat carrying a whole bagel on the 116th St platform", value: "a rat carrying a whole bagel on the 116th St platform" },
    { group: "City", label: "the Hungarian Pastry Shop line in the rain", value: "the Hungarian Pastry Shop line in the rain" },
    { group: "City", label: "the bodega guy already knows my order", value: "the bodega guy already knows my order" },
    { group: "Transplant", label: "first time seeing real snow, I'm from Texas", value: "first time seeing real snow, I'm from Texas" },
    { group: "Transplant", label: "took the express by accident and ended up in Harlem", value: "took the express by accident and ended up in Harlem" },
    { group: "Transplant", label: "my mom keeps asking if the subway is safe", value: "my mom keeps asking if the subway is safe" },
    { group: "Transplant", label: "paid $9 for an iced coffee and said thank you", value: "paid $9 for an iced coffee and said thank you" },
    { group: "Transplant", label: "nobody here says hi back and I keep trying", value: "nobody here says hi back and I keep trying" },
  ],
  examples: [
    { group: "Campus", label: "Campus voice", value: "Butler at 2am is a lifestyle, not a location.\nJJ's mozzarella sticks are my emotional support group.\nThe Low Steps have seen more breakups than my group chat." },
    { group: "City", label: "City voice", value: "This bodega cat has more job security than me.\nThe 1 train smells like a decision I didn't make.\nMorningside rent is my villain origin story." },
    { group: "Transplant", label: "Transplant voice", value: "Back home this would be a parking lot. Here it's a $14 sandwich and I said thank you.\nI took the express on purpose today. I'm basically a local now.\nTold my mom the subway is fine. Did not tell her about this." },
  ],
};
