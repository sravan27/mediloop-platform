
import React from 'react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import StaffMemberStatus from './StaffMemberStatus';
import StaffMemberActions from './StaffMemberActions';
import { StaffMember } from './types';
import { cn } from "@/lib/utils";
import { avatarToneClassForUserId } from "@/lib/avatarTone";
import { SelfPresenceStatusDot } from "@/components/user-menu/SelfPresenceStatusDot";
import { useCurrentUserHeadshotUrl } from "@/hooks/user/useCurrentUserHeadshotUrl";

interface StaffMemberListProps {
  staff: StaffMember[];
  currentUserId?: string;
  onViewMember: (memberId: string) => void;
  onEditMember: (memberId: string) => void;
  onTerminateMember: (memberId: string) => void;
  onToggleActive?: (memberId: string, status: 'active' | 'inactive') => void;
}

const StaffMemberList: React.FC<StaffMemberListProps> = ({ 
  staff, 
  currentUserId,
  onViewMember, 
  onEditMember, 
  onTerminateMember,
  onToggleActive
}) => {
  const selfHeadshot = useCurrentUserHeadshotUrl();

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Name</TableHead>
          <TableHead>Email</TableHead>
          <TableHead>Role</TableHead>
          <TableHead>Status</TableHead>
          <TableHead className="text-right">Actions</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {staff.map((member) => {
          const avatarUrl =
            currentUserId != null && currentUserId === member.id
              ? (selfHeadshot ?? member.avatar_url)
              : member.avatar_url;
            
          // Use the ID from the member object for action callbacks
          const memberId = member.user_id || member.id;
            
          return (
            <TableRow key={member.id}>
              <TableCell>
                <div className="flex items-center">
                  <div className="relative mr-2 inline-flex">
                    <Avatar className="h-8 w-8">
                      <AvatarImage src={avatarUrl} />
                      <AvatarFallback
                        className={cn("text-xs font-semibold", avatarToneClassForUserId(memberId))}
                      >
                        {member.full_name.charAt(0)}
                      </AvatarFallback>
                    </Avatar>
                    {currentUserId != null && currentUserId === member.id ? (
                      <SelfPresenceStatusDot size="sm" />
                    ) : null}
                  </div>
                  <div className="flex flex-col">
                    <span className="font-medium">{member.full_name}</span>
                    {currentUserId === member.id && (
                      <span className="text-xs text-muted-foreground">(You)</span>
                    )}
                  </div>
                </div>
              </TableCell>
              <TableCell>{member.email}</TableCell>
              <TableCell>
                <Badge variant="outline" className={
                  member.role === 'doctor' ? 'bg-blue-100 text-blue-800' :
                  member.role === 'pharmacist' ? 'bg-green-100 text-green-800' :
                  'bg-gray-100 text-gray-800'
                }>
                  {member.role.charAt(0).toUpperCase() + member.role.slice(1)}
                </Badge>
              </TableCell>
              <TableCell>
                <StaffMemberStatus 
                  status={member.status} 
                  onToggle={onToggleActive ? () => onToggleActive(memberId, member.status) : undefined}
                />
              </TableCell>
              <TableCell className="text-right">
                <StaffMemberActions 
                  memberId={memberId}
                  onView={onViewMember}
                  onEdit={onEditMember}
                  onTerminate={onTerminateMember}
                />
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
};

export default StaffMemberList;
