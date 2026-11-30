import {NextResponse} from "next/server";

import {proxyAuthenticatedBackend} from "@/lib/api/auth-backend";

// 进件资质文件(营业执照/身份证/开户许可证): 经后端转存易宝, 平台不落盘。
export async function POST(request: Request) {
  let body: FormData;
  try {
    body = await request.formData();
  } catch {
    return NextResponse.json({code: 40001, message: "请选择 6MB 以内的文件"}, {status: 400});
  }
  return proxyAuthenticatedBackend("/payment/supplier/onboard/upload", {method: "POST", body, cache: "no-store"});
}
