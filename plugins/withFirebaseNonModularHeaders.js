const { withDangerousMod } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

/**
 * This plugin adds ':modular_headers => true' to the specific Google pods
 * that Firebase requires in order to work with Swift static libraries.
 * This avoids having to use `use_frameworks! :linkage => :static` globally,
 * which would break the Firebase/React Native bridge.
 */
const withFirebaseModularHeaders = (config) => {
    return withDangerousMod(config, [
        'ios',
        async (config) => {
            const podfilePath = path.join(config.modRequest.projectRoot, 'ios', 'Podfile');
            let content = fs.readFileSync(podfilePath, 'utf8');

            // The specific pod declarations in the Expo-generated Podfile are inside
            // use_expo_modules! and use_native_modules! calls, so we inject our pods
            // after the 'use_react_native!' block
            const marker = "  use_frameworks! :linkage => podfile_properties['ios.useFrameworks'].to_sym if podfile_properties['ios.useFrameworks']";
            const modularHeaderPods = `
  # Force modular headers for Google pods required by Firebase (without use_frameworks! :static)
  pod 'GoogleUtilities', :modular_headers => true
  pod 'FirebaseCoreInternal', :modular_headers => true
  pod 'FirebaseCore', :modular_headers => true
  pod 'FirebaseCoreExtension', :modular_headers => true
  pod 'FirebaseAppCheckInterop', :modular_headers => true
  pod 'FirebaseAuthInterop', :modular_headers => true
  pod 'FirebaseMessagingInterop', :modular_headers => true
`;

            if (!content.includes('GoogleUtilities, :modular_headers => true')) {
                if (content.includes(marker)) {
                    content = content.replace(marker, marker + modularHeaderPods);
                } else {
                    // Fallback: inject after use_native_modules!
                    const fallbackMarker = '  config = use_native_modules!(config_command)';
                    if (content.includes(fallbackMarker)) {
                        content = content.replace(fallbackMarker, fallbackMarker + modularHeaderPods);
                    }
                }
                fs.writeFileSync(podfilePath, content);
                console.log('[withFirebaseModularHeaders] Injected modular_headers for Firebase Google pods');
            }

            return config;
        },
    ]);
};

module.exports = withFirebaseModularHeaders;
