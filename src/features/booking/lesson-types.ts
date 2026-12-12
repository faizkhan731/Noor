/**
 * What a viewer is shown for a lesson. Plain data, no server imports, so client and
 * server components can both use it.
 *
 * `provider` is where the link goes. `canStartMeet` is true only for the teacher
 * when Google is configured and connected and no Meet link exists yet: the "Start"
 * control then calls the `startLesson` action instead of opening the Jitsi `url`.
 */
export type LessonInfo = {
  url: string;
  provider: 'google-meet' | 'jitsi';
  canStartMeet?: boolean;
  bookingId?: string;
};
