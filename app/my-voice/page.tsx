import type { Metadata } from "next"
import Link from "next/link"

import { MyVoice } from "@/components/my-voice"
import { MY_VOICE_ENABLED } from "@/lib/features"

export const metadata: Metadata = { title: "My Voice — AI Voice" }

export default function Page() {
  if (!MY_VOICE_ENABLED)
    return (
      <main className="mx-auto max-w-xl p-4 py-16 text-center">
        <h2 className="text-lg font-semibold">My Voice is turned off</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Voice cloning needs a paid Google project, so it&apos;s disabled while you use the free tier. To turn it on
          later, enable billing and set <code>NEXT_PUBLIC_ENABLE_MY_VOICE=true</code> in <code>.env</code>.
        </p>
        <Link href="/" className="mt-6 inline-block text-sm underline">Back to the studio</Link>
      </main>
    )
  return <MyVoice />
}
