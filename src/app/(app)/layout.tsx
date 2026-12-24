import type { ReactNode } from "react";
import { ChatSessionProvider } from "@/components/providers/ChatSessionProvider";

export default function AppRoutesLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return <ChatSessionProvider>{children}</ChatSessionProvider>;
}
