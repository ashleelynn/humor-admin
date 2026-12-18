"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/admin";
import { isMood, MAX_LENGTH } from "@/lib/confessions";
import { PHOTO_BUCKET } from "@/lib/photo-booth";

const clean = (v: FormDataEntryValue | null) => String(v ?? "").replace(/\s+/g, " ").trim();
const back = (id: number, msg: string) => redirect(`/media/${id}?msg=${encodeURIComponent(msg)}`);

// UPDATE the drop's theme and alt text.
export async function updateDrop(formData: FormData) {
  const { supabase } = await requireAdmin();
  const id = Number(formData.get("id"));
  const theme = clean(formData.get("theme"));
  const altText = clean(formData.get("alt_text"));
  if (!theme || theme.length > 80) back(id, "The theme needs 1–80 characters.");
  if (altText.length > 300) back(id, "Keep the alt text under 300 characters.");

  const { error } = await supabase.from("generations").update({ theme, alt_text: altText || null }).eq("id", id);
  revalidatePath("/media");
  back(id, error ? error.message : "Drop saved.");
}

// UPDATE one caption's text and mood.
export async function updateCaption(formData: FormData) {
  const { supabase } = await requireAdmin();
  const id = Number(formData.get("id"));
  const dropId = Number(formData.get("generation_id"));
  const mood = String(formData.get("mood"));
  const body = clean(formData.get("body"));
  if (!isMood(mood)) back(dropId, "Pick a mood.");
  if (!body || body.length > MAX_LENGTH) back(dropId, `Captions need 1–${MAX_LENGTH} characters.`);

  const { error } = await supabase.from("captions").update({ mood, body }).eq("id", id);
  revalidatePath("/media");
  back(dropId, error ? error.message : "Caption saved.");
}

// CREATE a caption by hand in an empty slot (a drop holds three).
export async function addCaption(formData: FormData) {
  const { supabase } = await requireAdmin();
  const dropId = Number(formData.get("generation_id"));
  const position = Number(formData.get("position"));
  const mood = String(formData.get("mood"));
  const body = clean(formData.get("body"));
  if (!isMood(mood)) back(dropId, "Pick a mood.");
  if (!body || body.length > MAX_LENGTH) back(dropId, `Captions need 1–${MAX_LENGTH} characters.`);

  const { error } = await supabase.from("captions").insert({ generation_id: dropId, position, mood, body });
  revalidatePath("/media");
  back(dropId, error ? error.message : "Caption added.");
}

// DELETE one caption (its votes go with it).
export async function deleteCaption(formData: FormData) {
  const { supabase } = await requireAdmin();
  const id = Number(formData.get("id"));
  const dropId = Number(formData.get("generation_id"));
  const { error } = await supabase.from("captions").delete().eq("id", id);
  revalidatePath("/media");
  back(dropId, error ? error.message : "Caption deleted.");
}

// DELETE the whole drop: the photo file, the row, and (by cascade) its captions and votes.
export async function deleteDrop(formData: FormData) {
  const { supabase } = await requireAdmin();
  const id = Number(formData.get("id"));
  const { data: drop, error: readError } = await supabase.from("generations").select("image_path").eq("id", id).single();
  if (readError) back(id, readError.message);

  const { error } = await supabase.from("generations").delete().eq("id", id);
  if (error) back(id, error.message);

  const { error: fileError } = await supabase.storage.from(PHOTO_BUCKET).remove([drop!.image_path]);
  if (fileError) console.error("Deleting the photo file failed", fileError);

  revalidatePath("/media");
  redirect(`/media?msg=${encodeURIComponent(`Drop #${id} deleted.`)}`);
}
