import { NextRequest, NextResponse } from "next/server";

/**
 * Pictures shared to Spendli go to this address, but public/sw.js takes them
 * before they leave the phone. Only when it is not running yet does the request
 * come here, and then the person is asked to pick the picture.
 */
const toApp = (request: NextRequest) =>
  NextResponse.redirect(new URL("/?open=shared", request.url), 303);

export { toApp as GET, toApp as POST };
