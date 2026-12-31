import type { Metadata } from "next";
import { DeployView } from "@/components/DeployView";

export const metadata: Metadata = { title: "XENOID · Deploy", robots: { index: false } };

export default function DeployPage() {
  return <DeployView />;
}
