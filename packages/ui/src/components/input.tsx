import { Input as InputPrimitive } from "@base-ui/react/input"
import { fieldSurface } from "@def9/ui/lib/control"
import { cn } from "@def9/ui/lib/utils"

function Input({ className, ...props }: InputPrimitive.Props) {
  return (
    <InputPrimitive
      data-slot="input"
      className={cn(fieldSurface, "h-8 w-full pointer-coarse:h-11", className)}
      {...props}
    />
  )
}

export { Input }
