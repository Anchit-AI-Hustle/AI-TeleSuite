"use client";

import { leaveDemo } from '@/lib/demo';
import Link from "next/link";
import { usePathname } from "next/navigation";
import React, { useState, useEffect, useMemo } from "react";
import {
  Sidebar,
  SidebarHeader,
  SidebarContent,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarFooter,
  SidebarSeparator,
} from "@/components/ui/sidebar";
import { Logo } from "@/components/icons/logo";
import { cn } from "@/lib/utils";
import { 
    Home, Lightbulb, MessageSquareReply, LayoutDashboard, Database, BookOpen, 
    ListChecks, Mic2, AreaChart, UserCircle, FileSearch, BarChart3, 
    Presentation, ListTree, Voicemail, Ear, Users as UsersIcon,
    Briefcase, Headset, CodeSquare, Settings2, PieChart, ShoppingBag, Activity, Bot, DownloadCloud, BarChartBig, Folder, LogOut,
    PhoneCall, Workflow, Sparkles
} from "lucide-react";
import { Label } from "@/components/ui/label";
import { LoadingSpinner } from "@/components/common/loading-spinner";
import { useUserProfile } from '@/hooks/useUserProfile';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { useFeatureLogger } from '@/lib/feature-logger';
import { Button } from "@/components/ui/button";
import { USER_PROFILES } from "@/types";
import { ProductSelector } from "@/components/layout/product-selector";

interface AppSidebarProps {
  setIsPageLoading: (isLoading: boolean) => void;
}

type SidebarNavLeaf = {
  href: string;
  label: string;
  icon: React.ElementType;
};

type SidebarNavItem = {
  type: 'item';
  href: string;
  label: string;
  icon: React.ElementType;
};

type SidebarNavGroup = {
  type: 'group';
  label: string;
  icon: React.ElementType;
  items: SidebarNavLeaf[];
};

type SidebarNavSeparator = { type: 'separator' };

type SidebarNavEntry = SidebarNavItem | SidebarNavGroup | SidebarNavSeparator;

const navStructure: SidebarNavEntry[] = [
  { type: 'item', href: "/home", label: "Command Centre", icon: Home },
  { type: 'separator' },
  { type: 'group', label: "CRM & Revenue Operations", icon: UsersIcon, items: [
    { href: "/revenue-operations", label: "Contacts & Sales Pipeline", icon: UsersIcon },
    { href: "/revenue-operations?tab=customer360", label: "Customer 360", icon: UserCircle },
  ]},
  { type: 'group', label: "AI Sales Copilot", icon: Briefcase, items: [
    { href: "/pitch-generator", label: "Pitch Generator", icon: Lightbulb },
    { href: "/rebuttal-generator", label: "Rebuttal Assistant", icon: MessageSquareReply },
  ]},
  { type: 'group', label: "Dialer & Contact Centre", icon: Headset, items: [
    { href: "/telecalling-operations", label: "Dialer & Agent Console", icon: PhoneCall },
    { href: "/telecalling-mis", label: "Telecalling MIS", icon: BarChart3 },
  ]},
  { type: 'group', label: "AI Voice Agents", icon: Bot, items: [
    { href: "/voice-sales-agent", label: "AI Voice Sales Agent", icon: Voicemail },
    { href: "/voice-sales-dashboard", label: "AI Sales Conversation History", icon: LayoutDashboard },
    { href: "/voice-support-agent", label: "AI Voice Support Agent", icon: Ear },
    { href: "/voice-support-dashboard", label: "AI Support Conversation History", icon: LayoutDashboard },
  ]},
  { type: 'group', label: "Call Intelligence", icon: Mic2, items: [
    { href: "/call-automation", label: "Automated Call Ingestion", icon: Workflow },
    { href: "/batch-audio-downloader", label: "Recording Downloads", icon: DownloadCloud },
    { href: "/transcription", label: "Transcribe Recording", icon: Mic2 },
    { href: "/transcription-dashboard", label: "Transcript Library", icon: ListTree },
    { href: "/call-scoring", label: "Evaluate Call Quality", icon: ListChecks },
    { href: "/call-scoring-dashboard", label: "Quality Score History", icon: AreaChart },
    { href: "/combined-call-analysis", label: "Combined Call Analysis", icon: PieChart },
    { href: "/combined-call-analysis-dashboard", label: "Call Analysis History", icon: BarChart3 },
  ]},
  { type: 'group', label: "Content, Campaigns & Lifecycle", icon: MessageSquareReply, items: [
    { href: "/creative-studio", label: "Universal Content & Creative Studio", icon: Sparkles },
    { href: "/engagement-studio", label: "Post-call Message Studio", icon: MessageSquareReply },
  ]},
  { type: 'group', label: "Training & Enablement", icon: BookOpen, items: [
    { href: "/create-training-deck", label: "Create Training Material", icon: BookOpen },
    { href: "/training-material-dashboard", label: "Training Library", icon: Presentation },
  ]},
  { type: 'group', label: "Analytics & Reporting", icon: BarChartBig, items: [
    { href: "/data-analysis", label: "AI Data Analyst", icon: FileSearch },
    { href: "/data-analysis-dashboard", label: "Saved Analyses", icon: BarChart3 },
  ]},
  { type: 'separator' },
  { type: 'group', label: "Products & Knowledge", icon: ShoppingBag, items: [
    { href: "/products", label: "Product Catalogue", icon: ShoppingBag },
    { href: "/knowledge-base", label: "Knowledge Base", icon: Database },
    { href: "/knowledge-base-dashboard", label: "Knowledge Library", icon: ListTree },
  ]},
  { type: 'group', label: "Administration", icon: Settings2, items: [
    { href: "/activity-dashboard", label: "Activity & Audit Log", icon: Activity },
  ]},
];

const getItemIsActive = (itemHref: string, currentPath: string): boolean => {
  const currentCleanPathname = currentPath.endsWith('/') && currentPath.length > 1 ? currentPath.slice(0, -1) : currentPath;
  const currentCleanItemHref = itemHref.endsWith('/') && itemHref.length > 1 ? itemHref.slice(0, -1) : itemHref;

  if (currentCleanItemHref === "/home") {
      return currentCleanPathname === currentCleanItemHref;
  }
  return currentCleanPathname === currentCleanItemHref || currentCleanPathname.startsWith(currentCleanItemHref + '/');
};


export function AppSidebar({ setIsPageLoading }: AppSidebarProps) {
  const pathname = usePathname();
  const [isTransitioningTo, setIsTransitioningTo] = useState<string | null>(null);
  const { currentProfile, setCurrentProfile } = useUserProfile();
  const { logNavigation, logComponent } = useFeatureLogger();

  const activeGroupLabel = useMemo(() => {
    if (!pathname) return null;
    const activeGroup = navStructure.find((group): group is SidebarNavGroup => 
        group.type === 'group' && group.items?.some(item => getItemIsActive(item.href, pathname))
    );
    return activeGroup?.label;
  }, [pathname]);

  const [openAccordionItems, setOpenAccordionItems] = useState<string[]>(activeGroupLabel ? [activeGroupLabel] : []);
  
  useEffect(() => {
    if (activeGroupLabel) setOpenAccordionItems(prev => prev.includes(activeGroupLabel) ? prev : [...prev, activeGroupLabel]);
  }, [activeGroupLabel]);


  const handleLinkClick = (href: string) => {
    if (!pathname) return;
    
    const cleanPathname = pathname.endsWith('/') && pathname.length > 1 ? pathname.slice(0, -1) : pathname;
    const cleanHref = href.endsWith('/') && href.length > 1 ? href.slice(0, -1) : href;

    if (cleanPathname !== cleanHref) {
      // Log navigation event
      logNavigation(cleanPathname, cleanHref);
      
      // Log component interaction
      logComponent('AppSidebar', 'navigation', {
        fromPath: cleanPathname,
        toPath: cleanHref,
        userProfile: currentProfile,
      });
      
      setIsTransitioningTo(href); 
      setIsPageLoading(true);     
    } else {
      setIsTransitioningTo(null);
      setIsPageLoading(false); 
    }
  };

  const handleLogout = () => {
    if (pathname) {
      logNavigation(pathname, '/login');
    }
    logComponent('AppSidebar', 'logout', {
      userProfile: currentProfile,
      fromPath: pathname,
    });
    setIsTransitioningTo(null);
    setIsPageLoading(true);
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem('aiTeleSuiteActiveUserProfile');
    }
    setCurrentProfile(USER_PROFILES[0] ?? "Anchit");
    // Clear the httpOnly session cookie on the server, then load the sign-in
    // page fresh so no cached signed-in page survives.
    leaveDemo();   // "Sign out" in the demo leaves the demo
    void fetch('/api/auth', { method: 'DELETE' })
      .catch(() => undefined)
      .finally(() => window.location.assign('/login'));
  };

  const renderNavItem = (item: SidebarNavLeaf, isSubItem = false) => {
    if (!pathname) return null;
    
    const isActiveForStyling = getItemIsActive(item.href, pathname);
    const showItemSpecificLoading = isTransitioningTo === item.href;

    const commonButtonProps = {
      isActive: isActiveForStyling,
      tooltip: { children: item.label, className: "bg-card text-card-foreground border-border" },
      className: cn(
        "justify-start w-full",
        showItemSpecificLoading ? "opacity-70 cursor-wait" : "",
        "transition-colors duration-150 ease-in-out",
        isSubItem ? "text-xs py-2 pl-2 pr-2 hover:bg-sidebar-accent/70" : "",
        isActiveForStyling && isSubItem ? "bg-sidebar-accent text-sidebar-accent-foreground font-medium" : ""
      ),
    };
    
    const content = (
        <>
            {showItemSpecificLoading ? (
                <LoadingSpinner size={16} className="shrink-0 text-primary" />
            ) : (
                <item.icon className={cn("shrink-0", isSubItem ? "h-3.5 w-3.5" : "h-4 w-4")} />
            )}
            <span>{item.label}</span>
        </>
    );

    return (
      <SidebarMenuItem key={item.href}>
        <Link prefetch={false} href={item.href} aria-current={isActiveForStyling ? "page" : undefined} onClick={() => handleLinkClick(item.href)} className="w-full block">
          {isSubItem ? (
            <div
              className={cn(
                "flex w-full items-center gap-2 overflow-hidden rounded-md p-2 text-left text-sm outline-hidden ring-sidebar-ring transition-[color,background-color] duration-150 ease-in-out hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 active:bg-sidebar-accent active:text-sidebar-accent-foreground disabled:pointer-events-none disabled:opacity-50 group-has-data-[sidebar=menu-action]/menu-item:pr-8 aria-disabled:pointer-events-none aria-disabled:opacity-50",
                commonButtonProps.className
              )}
              data-active={isActiveForStyling}
            >
              {content}
            </div>
          ) : (
            <SidebarMenuButton {...commonButtonProps}>
              {content}
            </SidebarMenuButton>
          )}
        </Link>
      </SidebarMenuItem>
    );
  };
  
  return (
    <Sidebar variant="sidebar" collapsible="icon" side="left">
      <SidebarHeader className="p-4 items-center">
        <Link prefetch={false} href="/home" className="flex items-center gap-2 group-data-[collapsible=icon]:justify-center" onClick={() => handleLinkClick("/home")}>
          <Logo className="shrink-0" />
          <span className="font-semibold text-lg text-primary group-data-[collapsible=icon]:hidden">
            AI TeleSuite
          </span>
        </Link>
        <div className="w-full group-data-[collapsible=icon]:hidden"><ProductSelector /></div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarMenu>
            <Accordion 
                type="multiple" 
                value={openAccordionItems} 
                onValueChange={setOpenAccordionItems} 
                className="w-full group-data-[collapsible=icon]:hidden"
            >
            {navStructure.map((navSection, idx) => {
                if (navSection.type === 'separator') {
                    return <SidebarSeparator key={`sep-${idx}`} className="my-1 group-data-[collapsible=icon]:hidden"/>
                }
                if (navSection.type === 'item') {
                    return renderNavItem(navSection);
                }
                if (navSection.type === 'group') {
                    const GroupIcon = navSection.icon;
                    return (
                        <AccordionItem value={navSection.label || ''} key={navSection.label} className="border-b-0">
                            <AccordionTrigger className="py-2 px-2 text-left hover:no-underline hover:bg-sidebar-accent/50 rounded-md text-sm font-medium text-sidebar-foreground/90 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:size-8 group-data-[collapsible=icon]:p-2 [&>svg]:ml-auto">
                                <div className="flex items-center gap-2 group-data-[collapsible=icon]:hidden">
                                    <GroupIcon className="shrink-0 h-4 w-4" />
                                    <span>{navSection.label}</span>
                                </div>
                                <GroupIcon className="shrink-0 h-5 w-5 hidden group-data-[collapsible=icon]:block" />
                            </AccordionTrigger>
                            <AccordionContent className="pt-1 pb-0 pl-1 group-data-[collapsible=icon]:hidden">
                                <SidebarMenu className="ml-3 border-l border-sidebar-border/50 pl-2 py-1">
                                    {navSection.items?.map(item => renderNavItem(item, true))}
                                </SidebarMenu>
                            </AccordionContent>
                        </AccordionItem>
                    );
                }
                return null;
            })}
            </Accordion>
            
            <div className="hidden group-data-[collapsible=icon]:flex group-data-[collapsible=icon]:flex-col group-data-[collapsible=icon]:gap-1">
                 {navStructure.map((navSection, idx) => {
                    if(navSection.type === 'separator') return <SidebarSeparator key={`isep-${idx}`} />;
                    if (navSection.type === 'item') {
                        return renderNavItem(navSection);
                    }
                    if (navSection.type === 'group') {
                        return (
                            <React.Fragment key={`${navSection.label}-collapsed-group`}>
                                {navSection.items?.map(item => renderNavItem(item))}
                            </React.Fragment>
                        );
                    }
                    return null;
                })}
            </div>

        </SidebarMenu>
      </SidebarContent>
      <SidebarSeparator />
      <SidebarFooter className="p-2 space-y-2">
        <div className="group-data-[collapsible=icon]:hidden px-2 py-1 space-y-1">
          <Label className="text-xs text-sidebar-foreground/80 flex items-center gap-1.5">
              <UserCircle size={14} />
              Profile: {currentProfile}
          </Label>
        </div>
        <div className="group-data-[collapsible=icon]:flex group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:items-center hidden">
          <UserCircle size={20} />
        </div>
        <Button
          type="button"
          variant="outline"
          className="w-full justify-center gap-2 text-sm"
          onClick={handleLogout}
          title="Logout"
        >
          <LogOut className="h-4 w-4" />
          <span className="group-data-[collapsible=icon]:hidden">Logout</span>
        </Button>
      </SidebarFooter>
    </Sidebar>
  );
}
