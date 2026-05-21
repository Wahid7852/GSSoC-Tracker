
"use client";

import { useState } from "react";
import { RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";

export function RefreshLeaderboardButton() {
  const [isRefreshing, setIsRefreshing] = useState(false);

  async function handleRefresh() {
    if (isRefreshing) return;
    
    setIsRefreshing(true);
    
    try {
      const response = await fetch("/api/leaderboard/refresh", {
        method: "POST"
      });
      
      const data = await response.json();
      
      if (data.success) {
        window.location.reload();
      } else {
        alert(data.error || "Failed to refresh leaderboard");
      }
    } catch (error) {
      alert("Failed to refresh leaderboard");
    } finally {
      setIsRefreshing(false);
    }
  }

  return (
    <Button
      onClick={handleRefresh}
      disabled={isRefreshing}
      className="flex items-center gap-2"
    >
      <RefreshCw
        className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`}
        aria-hidden="true"
      />
      {isRefreshing ? "Refreshing..." : "Refresh Leaderboard"}
    </Button>
  );
}

