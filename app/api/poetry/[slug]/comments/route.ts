import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabaseAdmin";

export async function GET(
  _req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase
    .from("poem_comments")
    .select("id, author, body, created_at")
    .eq("slug", slug)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ comments: data ?? [] });
}

export async function POST(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const payload = await req.json().catch(() => null);

  const author = String(payload?.author ?? "").trim().slice(0, 60);
  const body = String(payload?.body ?? "").trim().slice(0, 1000);

  if (!author || !body) {
    return NextResponse.json(
      { error: "Name and comment are required." },
      { status: 400 }
    );
  }

  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase
    .from("poem_comments")
    .insert({ slug, author, body })
    .select("id, author, body, created_at")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ comment: data }, { status: 201 });
}