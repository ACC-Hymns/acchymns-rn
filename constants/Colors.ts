/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://reactnativeunistyles.vercel.app), etc.
 */



const tintColorLight = '#000';
const tintColorDark = '#fff';
export const Colors  = {
  light: {
    liquidGlass: 'rgba(255, 255, 255, 0.5)',
    liquidGlassFrosted: 'rgba(255, 255, 255, 0.6)',
    text: '#000000',
    fadedText: '#8A9199', // More faded text color
    artistText: '#8A9199',
    background: '#F2F2F7',
    songBackground: '#fff',
    tint: tintColorLight,
    icon: '#687076',
    tabIconDefault: '#687076',
    tabIconSelected: tintColorLight,
    primary: '#007AFF',
    primaryFaded: '#adc6ff',
    headerBackground: '#f8f8f8',
    headerTransparent: 'rgba(255, 255, 255, 0.0)',
    searchBarBackground: '#E3E3E9',
    iosBlue: '#007AFF',
    border: 'rgba(0, 0, 0, 0.12)',
    handleBar: '#0a0a0a',
    fadedIcon: '#C5C8CC',
    divider: '#e8e8e8',
    destructive: '#fd3b31',
    settingsButton: '#fff',
    settingsButtonTransparent: 'rgba(255, 255, 255, 0.0)',
    buttonTap: '#DDDDDD',
    tabRipple: 'rgba(0, 0, 0, 0.12)',
  },
  dark: {
    liquidGlass: 'rgba(85, 85, 85, 0.1)',
    liquidGlassFrosted: 'rgba(39, 39, 39, 0.75)',
    text: '#FFFFFF',
    fadedText: '#787E83', // More faded text color
    artistText: 'rgb(201, 201, 201)',
    background: '#000',
    songBackground: '#000',
    settingsButton: '#141414',
    settingsButtonTransparent: 'rgba(20, 20, 20, 0.0)',
    tint: tintColorDark,
    icon: '#9BA1A6',
    tabIconDefault: '#9BA1A6',
    tabIconSelected: tintColorDark,
    primary: '#007AFF',
    primaryFaded: '#2b4678',
    headerTransparent: 'rgba(255, 255, 255, 0.0)',
    headerBackground: '#1c1e1d',
    searchBarBackground: '#1C1C1E',
    iosBlue: '#007AFF',
    border: 'rgba(255, 255, 255, 0.4)',
    handleBar: '#dcdcdc',
    fadedIcon: '#9BA1A6',
    divider: '#333333',
    destructive: '#fd3b31',
    buttonTap: '#141414',
    tabRipple: 'rgba(255, 255, 255, 0.12)',
  },
};


export const supportedThemes = ['system', 'light', 'dark'];