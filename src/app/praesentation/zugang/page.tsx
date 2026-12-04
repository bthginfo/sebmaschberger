import { notFound } from 'next/navigation';
import { getDraftConfig } from '@/lib/db';
import { presentationStudioEnabledIn } from '@/lib/presentations/enabled';
import { PresentationAccess } from '@/components/presentations/shared-presentation';

export default async function Page() {
  if (!presentationStudioEnabledIn(await getDraftConfig())) notFound();
  return <PresentationAccess />;
}
