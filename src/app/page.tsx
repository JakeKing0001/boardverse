import type { Metadata } from "next";
import React from "react";
import MainPage from "./components/MainPage";

export const metadata: Metadata = {
  title: "Scacchi in due, online o contro Stockfish",
  description: "Gioca a scacchi senza account in due sullo stesso schermo o contro Stockfish, oppure crea una stanza online.",
};

/**
 * The main entry point for the home page of the application.
 * 
 * Renders the {@link MainPage} component as the primary content.
 *
 * @returns {JSX.Element} The rendered home page component.
 */
export default function HomePage() {
  return <>
    <MainPage />
  </>
}
