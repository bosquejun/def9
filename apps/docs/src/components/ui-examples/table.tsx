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
          <TableHead className="text-right">Tasks</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {[
          ["Jo Cruz", "Editor", 12],
          ["Sam Lee", "Viewer", 3],
          ["Lia Ramos", "Admin", 26],
        ].map(([name, role, tasks]) => (
          <TableRow key={name}>
            <TableCell>{name}</TableCell>
            <TableCell>{role}</TableCell>
            <TableCell className="text-right">{tasks}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
