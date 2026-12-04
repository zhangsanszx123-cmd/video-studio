import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import nextEnv from "@next/env";
import { AccountError, createFirstAdmin } from "../src/lib/accounts";

async function main() {
  if (!process.stdin.isTTY || !process.stdout.isTTY) throw new AccountError("请在本机交互式终端运行此命令。");
  nextEnv.loadEnvConfig(process.cwd(), true);

  let hidden = false;
  const output = new Writable({
    write(chunk, _encoding, callback) {
      if (hidden) callback();
      else process.stdout.write(chunk, callback);
    },
  });
  const prompt = createInterface({ input: process.stdin, output, terminal: true });
  prompt.on("SIGINT", () => prompt.close());
  try {
    const email = (await prompt.question("管理员邮箱：")).trim().toLowerCase();
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AccountError("请输入有效的邮箱地址。");
    const defaultName = email.split("@")[0].slice(0, 40);
    const name = (await prompt.question(`管理员昵称（回车使用 ${defaultName}）：`)).trim() || defaultName;
    if (name.length > 40) throw new AccountError("昵称不能超过 40 个字符。");
    process.stdout.write("管理员密码（至少 12 个字符，输入时隐藏）：");
    hidden = true;
    const password = await prompt.question("");
    process.stdout.write("\n再次输入密码：");
    const confirmation = await prompt.question("");
    process.stdout.write("\n");
    if (password !== confirmation) throw new AccountError("两次密码不一致。");
    await createFirstAdmin({ name, email, password });
    console.log("管理员已创建。请打开 /admin/login 登录。");
  } finally {
    prompt.close();
  }
}

main().catch(error => {
  console.error(error instanceof AccountError ? error.message : "无法创建管理员，请检查终端和数据目录。");
  process.exitCode = 1;
});
