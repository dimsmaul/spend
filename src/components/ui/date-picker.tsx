import * as React from "react"
import { CalendarIcon } from "lucide-react"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Calendar } from "@/components/ui/calendar"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export interface DatePickerProps
  extends Omit<React.ComponentProps<"input">, "value" | "onChange"> {
  value?: string
  onChange?: (value: string) => void
  placeholder?: string
  disabled?: boolean
  className?: string
  id?: string
}

function parseDate(str?: string): Date | undefined {
  if (!str) return undefined
  const parts = str.split("-")
  if (parts.length === 3) {
    const y = parseInt(parts[0], 10)
    const m = parseInt(parts[1], 10) - 1
    const d = parseInt(parts[2], 10)
    if (!isNaN(y) && !isNaN(m) && !isNaN(d)) {
      const date = new Date(y, m, d)
      if (!isNaN(date.getTime())) return date
    }
  }
  const fallback = new Date(str)
  return isNaN(fallback.getTime()) ? undefined : fallback
}

function formatDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, "0")
  const d = String(date.getDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

export function DatePicker({
  value,
  onChange,
  placeholder = "YYYY-MM-DD",
  disabled = false,
  className,
  id,
  ...props
}: DatePickerProps) {
  const [open, setOpen] = React.useState(false)
  const selectedDate = React.useMemo(() => parseDate(value), [value])

  const handleSelect = (date: Date | undefined) => {
    if (date) {
      const formatted = formatDate(date)
      onChange?.(formatted)
      setOpen(false)
    }
  }

  return (
    <div className={cn("relative flex items-center w-full", className)}>
      <Input
        id={id}
        type="text"
        placeholder={placeholder}
        value={value || ""}
        onChange={(e) => onChange?.(e.target.value)}
        disabled={disabled}
        className="w-full pr-10 font-normal"
        {...props}
      />
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={disabled}
              className="absolute right-0 h-full w-9 text-muted-foreground hover:text-foreground hover:bg-transparent"
              aria-label="Pilih tanggal di kalender"
            >
              <CalendarIcon className="h-4 w-4" />
            </Button>
          }
        />
        <PopoverContent className="w-auto p-0 z-50 bg-popover" align="end">
          <Calendar
            mode="single"
            selected={selectedDate}
            onSelect={handleSelect}
          />
        </PopoverContent>
      </Popover>
    </div>
  )
}
