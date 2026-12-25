"use client";

import { useEffect } from "react";
import { smoothAnchors } from "@/lib/smooth-anchors";

export function SmoothAnchors() {
  useEffect(() => smoothAnchors(), []);
  return null;
}
