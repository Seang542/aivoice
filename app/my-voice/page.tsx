import type { Metadata } from "next"

import { MyVoice } from "@/components/my-voice"

export const metadata: Metadata = { title: "My Voice — AI Voice" }

export default function Page() {
  return <MyVoice />
}
