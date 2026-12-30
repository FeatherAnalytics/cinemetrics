import { shareCard } from "@/lib/shareCard";

export const dynamic = "force-static";
export function GET() { return shareCard("movie-night"); }
