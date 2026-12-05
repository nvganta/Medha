import { useEffect } from "react";
import { Link, useParams } from "wouter";
import { useGetCapture, getGetCaptureQueryKey } from "@workspace/api-client-react";
import { ArrowLeft } from "lucide-react";
import { Shell, ErrorPanel } from "@/components/shell";
import { QuickCapture } from "@/components/capture/quick-capture";
import { ConfirmedCapture } from "@/components/capture/confirmed";

export default function CapturePage() {
  const { id } = useParams<{ id: string }>();
  const q = useGetCapture(id, {
    query: {
      queryKey: getGetCaptureQueryKey(id),
      refetchOnWindowFocus: false,
    },
  });
  const data = q.data;
  useEffect(() => { document.title = data ? `${data.title || data.bookTitle} · Medha` : "Pages · Medha"; }, [data]);

  const back = (
    <Link href={data ? `/books/${data.bookId}` : "/"} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground" data-testid="link-back-book">
      <ArrowLeft className="h-4 w-4" /> <span className="max-w-[9rem] truncate">{data?.bookTitle ?? "Shelf"}</span>
    </Link>
  );

  if (q.isLoading) return (
    <Shell right={back}>
      <div className="mt-10 space-y-3"><div className="skeleton h-3 w-24" /><div className="skeleton h-9 w-3/4" /></div>
      <div className="skeleton mt-8 h-40" /><div className="skeleton mt-4 h-56" />
    </Shell>
  );
  if (q.isError || !data) return <Shell right={back}><ErrorPanel message="These pages could not be loaded." onRetry={() => q.refetch()} /></Shell>;

  return (
    <Shell right={back}>
      <div key={data.status} className="fade-in">
        {data.status === "confirmed" ? <ConfirmedCapture capture={data} /> : <QuickCapture capture={data} />}
      </div>
    </Shell>
  );
}
