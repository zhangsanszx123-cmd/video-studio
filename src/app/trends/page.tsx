import { currentAccount } from "@/lib/session";
import DouyinHotBoard from "@/components/douyin-hot-board";

export const metadata = { title: "抖音热榜 · 映刻", description: "发现抖音热门话题，为下一条视频寻找选题灵感。" };

export default async function TrendsPage() {
  const account = await currentAccount();
  return <DouyinHotBoard signedIn={Boolean(account)} />;
}
