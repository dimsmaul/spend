import React from "react";
import { useAuth } from "@/stores/authStore";
import { useCurrencySync } from "../query/queries";

const Sync: React.FC = () => {
  useCurrencySync();
  return null;
};

/** Mounted next to the layout: loads the currency settings once someone is signed in. */
export const CurrencySync: React.FC = () => (useAuth().user ? <Sync /> : null);
