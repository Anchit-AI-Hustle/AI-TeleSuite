"use client";
import { AppSidebar } from '@/components/layout/app-sidebar';
import { SidebarInset } from '@/components/ui/sidebar';
import React, { useState } from 'react';
import { DemoBanner } from '@/components/layout/demo-banner';
export default function MainAppLayout({children}:{children:React.ReactNode}) {
  const [,setIsPageLoading]=useState(false);
  return <><AppSidebar setIsPageLoading={setIsPageLoading}/><SidebarInset className="min-w-0 overflow-x-hidden bg-background relative"><DemoBanner/><div className="min-w-0 p-4">{children}</div></SidebarInset></>;
}
