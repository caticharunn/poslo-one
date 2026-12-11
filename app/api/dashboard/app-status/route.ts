import { NextRequest, NextResponse } from 'next/server';
import { getOwnerContext } from '../../../../utils/ownerAuth';

// Da li vlasnik ima instaliranu novu aplikaciju (Expo token za obavijesti). Samo čitanje.
export async function GET(request: NextRequest) {
  const r = await getOwnerContext(request);
  if (r.response) return r.response;
  const { admin, user } = r.context;
  const { data, error } = await admin.from('native_push_tokens').select('token').eq('user_id', user.id).like('token', 'ExponentPushToken%').limit(1);
  if (error) return NextResponse.json({ installed: false });
  return NextResponse.json({ installed: (data || []).length > 0 });
}
