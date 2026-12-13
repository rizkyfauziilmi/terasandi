import type { Metadata } from "next";
import { DriveBrowser } from "./_components/drive-browser";

export const metadata: Metadata = {
  title: "My drive · Terasandi",
};

export default function Home() {
  return <DriveBrowser />;
}
