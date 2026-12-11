// Lets a screen send the user to the account card, which lives in the header.
import { createContext } from "react";

/** Opens the settings panel; undefined where there is no header. */
export const OpenAccountContext = createContext<(() => void) | undefined>(undefined);
