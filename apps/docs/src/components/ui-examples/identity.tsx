"use client"

import { Avatar, AvatarFallback } from "@def9/ui/components/avatar"
import { Badge } from "@def9/ui/components/badge"

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@def9/ui/components/table"
export default function Example() {
  return (
    <Table aria-label="Team access">
      <TableHeader>
        <TableRow>
          <TableHead>Member</TableHead>
          <TableHead>Access</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow>
          <TableCell>
            <div className="flex items-center gap-space-small">
              <Avatar aria-hidden>
                <AvatarFallback>JC</AvatarFallback>
              </Avatar>
              Jo Cruz
            </div>
          </TableCell>
          <TableCell>
            <Badge variant="success">Active</Badge>
          </TableCell>
        </TableRow>
      </TableBody>
    </Table>
  )
}
