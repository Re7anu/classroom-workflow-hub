import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useMembers } from "@/hooks/use-school-data";
import { supabase } from "@/integrations/supabase/client";
import { formatDue } from "@/lib/head";
import { errorMessage } from "@/lib/school";

type Comment = { id: string; author_id: string; body: string; created_at: string };

/**
 * The feedback comments on one piece of handed-in work, oldest first.
 * Pass `author` (course staff) to also show the form for adding and removing comments.
 */
export function SubmissionComments({
  title,
  submissionId,
  comments,
  author,
  queryKey,
}: {
  title: string;
  submissionId: string;
  comments: Comment[];
  author?: { id: string; studentName: string };
  /** The query that loaded these comments, refreshed after a change. */
  queryKey?: readonly unknown[];
}) {
  const queryClient = useQueryClient();
  const { nameOf } = useMembers();
  const [body, setBody] = useState("");
  const sorted = [...comments].sort((a, b) => a.created_at.localeCompare(b.created_at));

  const refresh = async () => {
    if (queryKey) await queryClient.invalidateQueries({ queryKey });
  };

  const add = useMutation({
    mutationFn: async (authorId: string) => {
      const { error } = await supabase
        .from("submission_comments")
        .insert({ submission_id: submissionId, author_id: authorId, body: body.trim() });
      if (error) throw error;
    },
    onSuccess: async () => {
      await refresh();
      setBody("");
      toast.success("Comment added");
    },
    onError: (e) => toast.error(errorMessage(e, "The comment could not be added.")),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("submission_comments").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: refresh,
    onError: (e) => toast.error(errorMessage(e, "The comment could not be removed.")),
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (author && body.trim() !== "") add.mutate(author.id);
  };

  const fieldId = `comment-${submissionId}`;
  return (
    <div className="space-y-3">
      <h4 className="text-sm font-semibold">{title}</h4>
      {sorted.length > 0 && (
        <ul className="space-y-2">
          {sorted.map((comment) => (
            <li key={comment.id} className="rounded-md border border-border bg-background p-3">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                <p className="min-w-0 truncate text-xs text-muted-foreground">
                  <span className="font-semibold text-foreground">{nameOf(comment.author_id)}</span> ·{" "}
                  {formatDue(comment.created_at)}
                </p>
                {author && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs"
                    onClick={() => remove.mutate(comment.id)}
                    disabled={remove.isPending}
                    aria-label={`Remove comment from ${formatDue(comment.created_at)}`}
                  >
                    Remove
                  </Button>
                )}
              </div>
              <p className="mt-1 whitespace-pre-wrap text-sm text-foreground">{comment.body}</p>
            </li>
          ))}
        </ul>
      )}
      {author && (
        <form onSubmit={submit} className="space-y-2">
          <Label htmlFor={fieldId} className="sr-only">
            Comment for {author.studentName}
          </Label>
          <Textarea
            id={fieldId}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={2000}
            rows={2}
            placeholder={`Write a comment for ${author.studentName}…`}
            className="bg-background"
          />
          <Button type="submit" variant="outline" size="sm" disabled={add.isPending || body.trim() === ""}>
            {add.isPending ? "Adding…" : "Add comment"}
          </Button>
        </form>
      )}
    </div>
  );
}
