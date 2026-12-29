import { createAdminClient } from '@/lib/supabase/admin';
import type { SupabaseClient } from '@supabase/supabase-js';

export async function uploadToBucket(params: {
  bucket: 'member-photos' | 'receipts' | 'certificates' | 'media' | 'sub-committee-files';
  path: string;
  file: File;
  fallbackClient: SupabaseClient;
  isPublic?: boolean;
}): Promise<{ publicUrl?: string; path?: string; error?: string }> {
  const admin = createAdminClient();
  const client = admin ?? params.fallbackClient;
  const shouldBePublic = params.isPublic ?? params.bucket !== 'sub-committee-files';

  // Ensure bucket exists when admin client is available
  if (admin) {
    const { data: buckets } = await admin.storage.listBuckets();
    const exists = (buckets ?? []).some((b) => b.name === params.bucket);
    if (!exists) {
      await admin.storage.createBucket(params.bucket, { public: shouldBePublic });
    }
  }

  const { error: upErr } = await client.storage
    .from(params.bucket)
    .upload(params.path, params.file, {
      contentType: params.file.type || 'application/octet-stream',
      upsert: true,
    });

  if (upErr) {
    return { error: upErr.message };
  }

  if (!shouldBePublic) {
    return { path: params.path };
  }

  const { data: pub } = client.storage.from(params.bucket).getPublicUrl(params.path);
  return { publicUrl: pub.publicUrl, path: params.path };
}
