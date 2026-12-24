import { Grenze, M_PLUS_1, M_PLUS_1_Code } from "next/font/google";

/** Self-hosted at build time by `next/font`; the CSP allows no other origin. */
const display = Grenze({ subsets: ["latin"], variable: "--font-grenze", weight: ["600", "700"] });
const body = M_PLUS_1({ subsets: ["latin"], variable: "--font-body" });
const mono = M_PLUS_1_Code({ subsets: ["latin"], variable: "--font-code" });

export const fontVariables = `${display.variable} ${body.variable} ${mono.variable}`;
