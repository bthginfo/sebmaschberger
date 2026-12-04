import { notFound, redirect } from 'next/navigation';
import { adminMetadata } from '@/lib/admin-i18n/server';
import { getSession } from '@/lib/auth';
import { getDraftConfig } from '@/lib/db';
import { presentationStudioEnabledIn } from '@/lib/presentations/enabled';
import { AdminApp } from '@/components/admin/admin-app';

export const dynamic = 'force-dynamic';

export function generateMetadata() {
  return adminMetadata('/admin/presentations');
}

/** Deep link to one presentation (also what the MCP tool presentation_link returns); `?present=1` opens it for presenting. */
export default async function PresentationPage({ params }: { params: Promise<{ id: string }> }) {
  if (!presentationStudioEnabledIn(await getDraftConfig())) notFound();
  const { id } = await params;
  if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id)) notFound();
  const session = await getSession();
  if (!session?.role) redirect("/admin/login");
  if (session.role !== 'owner' && session.role !== 'editor') redirect('/admin');
  return <AdminApp initialView="presentations" initialPresentationId={id} role={session.role} />;
}
