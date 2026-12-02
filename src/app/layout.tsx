import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "映刻 · 文案成片工作台",
  description: "从文案、配音到分镜画面的视频创作工作台。",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
