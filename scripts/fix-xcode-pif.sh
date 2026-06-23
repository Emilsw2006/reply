#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

echo "Closing Xcode and stuck build services..."
killall Xcode 2>/dev/null || true
killall Simulator 2>/dev/null || true
killall XCBBuildService 2>/dev/null || true
killall xcodebuild 2>/dev/null || true
killall SourceKitService 2>/dev/null || true
killall swift-frontend 2>/dev/null || true
killall CoreSimulatorService 2>/dev/null || true

echo "Resetting simulator service..."
xcrun simctl shutdown all 2>/dev/null || true
launchctl kickstart -k "gui/$(id -u)/com.apple.CoreSimulator.CoreSimulatorService" 2>/dev/null || true

echo "Removing Xcode build caches..."
cache_paths=(
  "$HOME/Library/Developer/Xcode/DerivedData"
  "$HOME/Library/Developer/Xcode/ModuleCache.noindex"
  "$HOME/Library/Developer/Xcode/Products"
  "$HOME/Library/Caches/com.apple.dt.Xcode"
  "$HOME/Library/Caches/org.swift.swiftpm"
  "$HOME/Library/org.swift.swiftpm"
)

if ! rm -rf "${cache_paths[@]}" 2>/dev/null; then
  echo "Some Xcode cache files need admin permission. macOS may ask for your password."
  sudo rm -rf "${cache_paths[@]}"
fi

echo "Refreshing CocoaPods workspace..."
cd "$ROOT_DIR/ios"
LANG=en_US.UTF-8 pod install

echo "Opening workspace..."
open "$ROOT_DIR/ios/REPLY.xcworkspace"

echo "Done. In Xcode, wait for indexing to finish, then build again."
