import { describe, expect, it } from "vitest";
import { getDeviceAndTagName, getDeviceNameFromTag, isNullTag, replaceDeviceNameInTag, splitTags } from "./tagHelper";

describe("TagHelper port", () => {
  it("reads the device from a tag", () => {
    expect(getDeviceNameFromTag("WELL-1.Motor.Temp")).toBe("WELL-1");
    expect(getDeviceNameFromTag("NoDevice")).toBe("");
    expect(getDeviceAndTagName("WELL-1.Motor.Temp")).toEqual(["WELL-1", "Motor.Temp"]);
  });

  it("replaces the device in one tag and in comma lists (C# output shape)", () => {
    expect(replaceDeviceNameInTag("WELL-1.Motor.Temp", "WELL-2")).toBe("WELL-2.Motor.Temp");
    expect(replaceDeviceNameInTag("A.x, A.y", "B")).toBe("B.x,B.y,");
    expect(replaceDeviceNameInTag("", "B")).toBe("");
  });

  it("splits tag lists and spots the NULL device", () => {
    expect(splitTags("A.x, A.y, ")).toEqual(["A.x", "A.y"]);
    expect(isNullTag("NULL.Rate")).toBe(true);
    expect(isNullTag("W.Rate")).toBe(false);
  });
});
