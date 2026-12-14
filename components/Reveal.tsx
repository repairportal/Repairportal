"use client";
import { useState } from "react";
export default function Reveal({ value }: { value: string }) {
  const [show, setShow] = useState(false);
  return <>{show ? value : "••••••"} <button type="button" className="sm ghost" onClick={() => setShow(!show)}>{show ? "Hide" : "Show"}</button></>;
}
