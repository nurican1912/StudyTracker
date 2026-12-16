import { appInitials, appColor } from "./apps";

test("appInitials", () => { expect(appInitials("Visual Studio Code")).toBe("VS"); expect(appInitials("Chrome")).toBe("Ch"); });
test("appColor is stable hsl", () => { expect(appColor("code")).toBe(appColor("code")); expect(appColor("code")).toMatch(/^hsl\(\d+ 55% 45%\)$/); });
