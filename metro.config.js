const { getDefaultConfig } = require("expo/metro-config");
const path = require("path");

const config = getDefaultConfig(__dirname);

const assetExts = [
  ...config.resolver.assetExts,
  "mov", "MOV", "mp4", "MP4", "png", "PNG", "jpg", "JPG", "jpeg", "JPEG", "webp"
];
config.resolver.assetExts = [...new Set(assetExts)];

const ignoredDirs = [
  "dist",
  "_web_backup",
  ".xcode-derived-data",
  "scratch",
  ".expo",
  path.join("ios", "build"),
  path.join("android", "build"),
  path.join("supabase", ".temp"),
];

const defaultBlockList = Array.isArray(config.resolver.blockList)
  ? config.resolver.blockList
  : [config.resolver.blockList];

config.resolver.blockList = [
  ...defaultBlockList,
  ...ignoredDirs.map((dir) => new RegExp(`${path.resolve(__dirname, dir).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\/.*`)),
].filter(Boolean);

module.exports = config;
