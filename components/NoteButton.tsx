import React from "react";
import { TouchableOpacity, Image } from "react-native";
import { useColorScheme } from "@/hooks/useColorScheme";
import { Clef, getNotePng, Note } from "@/constants/assets";
import { Colors } from "@/constants/Colors";
import Ionicons from '@react-native-vector-icons/ionicons'
import { isIOS26DesignEnabled } from "@/constants/iosDesign";

type NoteButtonProps = {
	note: Note;
	clef: Clef;
	onClick: () => void;
	/** Spoken label. Defaults to the note name (for example "C#"). */
	accessibilityLabel?: string;
	testID?: string;
};

const NoteButton = ({ note, clef, onClick, accessibilityLabel, testID }: NoteButtonProps) => {
	const theme = useColorScheme() ?? 'light';
    const isLiquidGlass = isIOS26DesignEnabled();

	if (note.length === 0) return (
		<TouchableOpacity onPress={onClick}
			accessibilityRole="button"
			accessibilityLabel={accessibilityLabel}
			testID={testID}
			style={{
				width: 65,
				height: 65,
				borderColor: Colors[theme].border,
				borderWidth: isLiquidGlass ? 0 : 1,
				borderRadius: 12,
				justifyContent: 'center',
				alignItems: 'center',
				backgroundColor: Colors[theme].settingsButton,
			}}>
			<Ionicons
				name={'musical-notes'}
				size={32}
				color={theme === 'dark' ? Colors.dark.text : Colors.light.text}
			/>
		</TouchableOpacity>
	);

	return (
		<TouchableOpacity
			onPress={onClick}
			accessibilityRole="button"
			accessibilityLabel={accessibilityLabel ?? note}
			testID={testID}
		>
			<Image
				source={getNotePng(note, clef)}
				style={{
					width: 65,
					height: 65,
					resizeMode: 'contain',
					borderColor: Colors[theme].border,
					borderWidth: isLiquidGlass ? 0 : 1,
					borderRadius: 12,
					backgroundColor: Colors[theme].settingsButton,
				}}
				tintColor={theme === 'dark' ? 'white' : 'black'}
			/>
		</TouchableOpacity>
	)
};

export default NoteButton;
