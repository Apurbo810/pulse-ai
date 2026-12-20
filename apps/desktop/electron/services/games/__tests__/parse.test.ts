// apps/desktop/electron/services/games/__tests__/parse.test.ts

import { describe, expect, it } from "vitest";

import { isLikelyTool, parseAppManifest, parseEpicItem, parseLibraryFolders, parseVdf } from "../parse";

// String.raw keeps the double backslashes exactly as they appear in Steam's files
const NEW_FORMAT = String.raw`
"libraryfolders"
{
	"0"
	{
		"path"		"C:\\Program Files (x86)\\Steam"
		"label"		""
		"apps"
		{
			"228980"		"150000000"
		}
	}
	"1"
	{
		"path"		"F:\\SteamLibrary"
	}
	"2"
	{
		"path"		"E:\\SteamLibrary"
	}
}`;

const OLD_FORMAT = String.raw`
"LibraryFolders"
{
	"TimeNextStatsReport"		"1700000000"
	"ContentStatsID"		"-12345"
	"1"		"D:\\SteamLibrary"
}`;

const MANIFEST = `
"AppState"
{
	"appid"		"730"
	"name"		"Counter-Strike 2"
	"installdir"		"Counter-Strike Global Offensive"
	"SizeOnDisk"		"35000000000"
}`;

describe("parseVdf", () => {
  it("reads nested objects and lower-cases keys", () => {
    const vdf = parseVdf('"Root" { "Key" "value" "Child" { "A" "1" } }');
    expect(vdf).toEqual({ root: { key: "value", child: { a: "1" } } });
  });

  it("does not treat // inside a quoted string as a comment", () => {
    expect(parseVdf('"a" "//server/share"')).toEqual({ a: "//server/share" });
  });

  it("ignores comments and survives broken input", () => {
    expect(parseVdf('// note\n"a" "b"')).toEqual({ a: "b" });
    expect(() => parseVdf('"a" { "b" ')).not.toThrow();
    expect(parseVdf("")).toEqual({});
  });
});

describe("parseLibraryFolders", () => {
  it("lists every library, on every drive", () => {
    expect(parseLibraryFolders(NEW_FORMAT)).toEqual([
      "C:\\Program Files (x86)\\Steam",
      "F:\\SteamLibrary",
      "E:\\SteamLibrary",
    ]);
  });

  it("reads the old format and ignores its statistics entries", () => {
    expect(parseLibraryFolders(OLD_FORMAT)).toEqual(["D:\\SteamLibrary"]);
  });

  it("returns nothing for other files", () => {
    expect(parseLibraryFolders("nonsense")).toEqual([]);
  });
});

describe("parseAppManifest", () => {
  it("reads name, folder and size", () => {
    expect(parseAppManifest(MANIFEST)).toEqual({
      appId: "730",
      name: "Counter-Strike 2",
      installDir: "Counter-Strike Global Offensive",
      sizeBytes: 35_000_000_000,
    });
  });

  it("rejects manifests with missing fields", () => {
    expect(parseAppManifest('"AppState" { "appid" "1" }')).toBeNull();
    expect(parseAppManifest("")).toBeNull();
  });
});

describe("isLikelyTool", () => {
  it("filters tools and runtimes, not games", () => {
    expect(isLikelyTool("Steamworks Common Redistributables", "228980")).toBe(true);
    expect(isLikelyTool("Proton 9.0")).toBe(true);
    expect(isLikelyTool("Counter-Strike 2", "730")).toBe(false);
    expect(isLikelyTool("Dead by Daylight")).toBe(false);
    expect(isLikelyTool("The Elder Scrolls V: Skyrim Special Edition")).toBe(false);
  });
});

describe("parseEpicItem", () => {
  const item = { DisplayName: "Fortnite", InstallLocation: "D:\\Epic\\Fortnite", AppName: "Fortnite" };

  it("reads an installed game", () => {
    expect(parseEpicItem(JSON.stringify(item))).toEqual({
      id: "epic:Fortnite", name: "Fortnite", source: "epic", installDir: "D:\\Epic\\Fortnite",
    });
  });

  it("skips incomplete installs, tools and bad files", () => {
    expect(parseEpicItem(JSON.stringify({ ...item, bIsIncompleteInstall: true }))).toBeNull();
    expect(parseEpicItem(JSON.stringify({ ...item, DisplayName: "Unreal Engine" }))).toBeNull();
    expect(parseEpicItem("not json")).toBeNull();
    expect(parseEpicItem("{}")).toBeNull();
  });
});