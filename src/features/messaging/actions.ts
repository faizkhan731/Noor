'use server';

import { z } from 'zod';

import { createAction } from '@/lib/actions/create-action';
import { fail, ok } from '@/lib/actions/errors';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

/**
 * Send a message.
 *
 * Redaction is NOT done here. A `BEFORE INSERT` trigger strips contact details
 * from the body when the booking has not been accepted (migration 0017), so it
 * applies to anything that reaches the table — including a direct PostgREST
 * call that never touches this action.
 */
export const sendMessage = createAction(
  {
    name: 'message.send',
    schema: z.object({
      conversationId: z.string().uuid(),
      body: z.string().trim().min(1).max(4000),
    }),
    auth: 'authenticated',
    rateLimit: 'messageSend',
  },
  async (ctx, input) => {
    const supabase = await createClient();

    // RLS restricts the insert to participants; this read exists so the other
    // party can be notified and so a non-participant gets a sentence rather
    // than a policy violation.
    const { data: conversation } = await supabase
      .from('conversations')
      .select('id, booking_id, application_id, conversation_participants(user_id)')
      .eq('id', input.conversationId)
      .maybeSingle();

    if (!conversation) return fail('NOT_FOUND', 'That conversation is not available.');

    const participants = conversation.conversation_participants.map((p) => p.user_id);
    if (!participants.includes(ctx.userId!)) {
      return fail('FORBIDDEN', 'You are not part of this conversation.');
    }

    const { data: message, error } = await supabase
      .from('messages')
      .insert({ conversation_id: input.conversationId, sender_id: ctx.userId!, body: input.body })
      .select('id, body, redacted, created_at')
      .single();

    if (error) {
      console.error('[message.send]', error.message);
      return fail('INTERNAL', 'Could not send that message.');
    }

    const other = participants.find((p) => p !== ctx.userId);
    if (other) {
      await createAdminClient()
        .from('notifications')
        .insert({
          user_id: other,
          kind: 'message',
          title: 'New message',
          body: message.redacted
            ? 'They sent you a message. Some contact details were hidden.'
            : message.body.slice(0, 120),
          // The thread, not the booking. A conversation now belongs to a booking
          // OR an application (migration 0032), and this used to interpolate
          // `booking_id` unconditionally — so every notification from the request
          // rail linked to `/dashboard/requests/null`.
          url: `/dashboard/messages/${conversation.id}`,
        });
    }

    return ok({
      id: message.id,
      body: message.body,
      // Reported back so the sender is told their number was removed, rather
      // than discovering it later from a confused reply.
      redacted: message.redacted,
      createdAt: message.created_at,
    });
  },
);

export const markConversationRead = createAction(
  {
    name: 'message.markRead',
    schema: z.object({ conversationId: z.string().uuid() }),
    auth: 'authenticated',
  },
  async (ctx, input) => {
    const supabase = await createClient();
    await supabase
      .from('conversation_participants')
      .update({ last_read_at: new Date().toISOString() })
      .eq('conversation_id', input.conversationId)
      .eq('user_id', ctx.userId!);

    return ok({ read: true });
  },
);
