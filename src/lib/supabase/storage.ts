import { createAdminClient } from '@/lib/supabase/admin';
import type { SupabaseClient } from '@supabase/supabase-js';

export async function uploadToBucket(params: {
  bucket: 'member-photos' | 'receipts' | 'certificates' | 'media';
  path: string;
  file: File;
  fallbackClient: SupabaseClient;
}): Promise<{ publicUrl?: string; error?: string }> {
  const admin = createAdminClient();
  const client = admin ?? params.fallbackClient;

  // Ensure bucket exists when admin client is available
  if (admin) {
    const { data: buckets } = await admin.storage.listBuckets();
    const exists = (buckets ?? []).some((b) => b.name === params.bucket);
    if (!exists) {
      await admin.storage.createBucket(params.bucket, { public: true });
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

  const { data: pub } = client.storage.from(params.bucket).getPublicUrl(params.path);
  return { publicUrl: pub.publicUrl };
}
