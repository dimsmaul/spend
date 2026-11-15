import React from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { useI18n } from "@/i18n";

interface CategoryBreakdownCardProps {
  categories: { name: string; amount: number; pct: number }[];
}

export const CategoryBreakdownCard: React.FC<CategoryBreakdownCardProps> = ({ categories }) => {
  const { t, formatCurrency } = useI18n();
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{t("reports.breakdownTitle")}</CardTitle>
        <CardDescription>{t("reports.breakdownDesc")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {categories.map((cat, idx) => (
          <div key={idx} className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="font-medium">{cat.name}</span>
              <span className="text-muted-foreground">
                {formatCurrency(cat.amount)} ({cat.pct}%)
              </span>
            </div>
            <Progress value={cat.pct} className="h-2" />
          </div>
        ))}
      </CardContent>
    </Card>
  );
};
