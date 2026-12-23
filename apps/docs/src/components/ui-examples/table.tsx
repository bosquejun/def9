"use client"
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@def9/ui/components/table"
export default function Example() {
  return (
    <Table aria-label="Team members">
      <TableHeader>
        <TableRow>
          <TableHead>Member</TableHead>
          <TableHead>Role</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {[
          ["Jo Cruz", "Editor"],
          ["Sam Lee", "Viewer"],
        ].map(([name, role]) => (
          <TableRow key={name}>
            <TableCell>{name}</TableCell>
            <TableCell>{role}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
