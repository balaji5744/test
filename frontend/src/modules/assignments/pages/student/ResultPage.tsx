import React, { useState, useEffect, useMemo } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  Award,
  ChevronLeft,
  CheckCircle,
  XCircle,
  FileText,
  User,
  Calendar,
  Download,
  Brain,
  MessageSquare,
  Sparkles,
  Loader2,
  Printer,
} from "lucide-react";
import { toPng } from "html-to-image";
import { jsPDF } from "jspdf";
import { useApp } from "../../../../context/AppContext";
import { Assignment, Submission, Answer, Question } from "../../types";
import { ResultCard } from "../../shared/ResultCard";
import { useAuthenticatedQuery } from "../../api/useAuthenticatedQuery";
import { assignmentService } from "../../api/assignmentService";
import { useStudentAssignments } from "../../hooks/useStudentAssignments";
import { CertificateTemplate } from "../../../certificates/components/CertificateTemplate";

export const ResultPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { currentUser, showToast, enrolledCourseIds = [] } = useApp();

  // Load the active assignment
  const {
    data: assignment,
    isLoading: isAssignmentLoading,
    error: assignmentError,
  } = useAuthenticatedQuery<Assignment>(
    () => assignmentService.getAssignmentById(id!),
    [id],
  );
  const isAssignmentError = !!assignmentError;

  const { submissions, isLoading: isSubmissionsLoading } =
    useStudentAssignments();

  const [isGradingSimulated, setIsGradingSimulated] = useState(false);
  const [activeSubmission, setActiveSubmission] = useState<Submission | null>(
    null,
  );
  const [isCertificateOpen, setIsCertificateOpen] = useState(false);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);

  const rawSubmission = useMemo(() => {
    return submissions.find((s) => s.assignmentId === id);
  }, [submissions, id]);

  // Handle grading state visually
  useEffect(() => {
    if (rawSubmission && rawSubmission.status === "Submitted") {
      setIsGradingSimulated(true);
      // Wait for backend to grade it or simulate checking for result
      const timerId = setTimeout(() => {
        setIsGradingSimulated(false);
        setActiveSubmission(rawSubmission);
      }, 2000);
      return () => clearTimeout(timerId);
    } else {
      setActiveSubmission(rawSubmission || null);
    }
  }, [rawSubmission]);

  const isLoading = isAssignmentLoading || isSubmissionsLoading;

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 space-y-4">
        <Loader2 className="w-10 h-10 text-[#6C1D5F] animate-spin" />
        <p className="text-sm font-mono text-gray-500 uppercase tracking-widest">
          Loading Performance Data...
        </p>
      </div>
    );
  }

  const isEnrolled = assignment
    ? enrolledCourseIds.includes(assignment.courseId)
    : false;
  const isPublished = assignment ? assignment.status !== "Draft" : false;

  if (isAssignmentError || !assignment || !isEnrolled || !isPublished) {
    return (
      <div className="text-center py-20 bg-white rounded-3xl border border-gray-150 p-8 max-w-md mx-auto my-12 space-y-4 shadow-sm">
        <XCircle className="w-12 h-12 text-[#FF6200] mx-auto" />
        <h3 className="text-lg font-display font-bold text-black uppercase tracking-tight">
          Access Denied
        </h3>
        <p className="text-sm text-gray-500 leading-relaxed">
          {isAssignmentError
            ? "There was an error loading this assignment."
            : !assignment
              ? "The requested result criteria matches no active modules."
              : !isEnrolled
                ? "You are not enrolled in the course associated with this assignment."
                : "This assignment is currently in a Draft state and has not been published yet."}
        </p>
        <button
          onClick={() => navigate("/student/dashboard")}
          className="px-5 py-2 bg-[#6C1D5F] hover:bg-[#541449] text-white text-xs font-semibold rounded-md transition-all cursor-pointer shadow-3xs"
        >
          Return to Dashboard
        </button>
      </div>
    );
  }

  // Handle downloading report as functional `.txt` performance file
  const handleDownloadReport = () => {
    if (!activeSubmission) return;

    const reportContent = `
===================================================================
              EXECUTIVE LEARNING SYSTEM - PERFORMANCE REPORT
===================================================================
Assignment:   ${assignment.title}
Course:       ${assignment.courseTitle}
Student:      ${activeSubmission.studentName}
Submitted At: ${activeSubmission.submittedAt}
Status:       ${activeSubmission.status}
-------------------------------------------------------------------
Score Secured: ${activeSubmission.score || 0} / ${assignment.totalMarks} Marks
Percentage:    ${Math.round(((activeSubmission.score || 0) / assignment.totalMarks) * 100)}%
Grader:        ${activeSubmission.gradedBy || "Pending Review"}
Graded At:     ${activeSubmission.gradedAt || "N/A"}
-------------------------------------------------------------------
EVALUATOR COMMENDATIONS & FEEDBACK:
"${activeSubmission.graderFeedback || "No comments entered."}"
===================================================================
Report generated on: ${new Date().toLocaleString()}
    `.trim();

    const blob = new Blob([reportContent], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${assignment.title.toLowerCase().replace(/\s+/g, "_")}_report.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast("Downloaded report sheet successfully.", "success");
  };

  const handleDownloadPDF = async () => {
    const element = document.getElementById("certificate-container");
    if (!element) {
      showToast("Certificate element not found on screen.", "error");
      return;
    }

    setIsGeneratingPdf(true);
    showToast("Generating high-fidelity PDF, please wait...", "info");

    try {
      // Use html-to-image to convert the DOM node directly to a high-resolution PNG.
      // This is extremely reliable compared to html2canvas because html-to-image
      // extracts computed element styles directly and packages them into an SVG foreignObject,
      // completely bypassing the manual CSS stylesheet parsing that crashes on modern features like oklab/oklch.
      const imgData = await toPng(element, {
        quality: 0.95,
        pixelRatio: 2.0, // Ensures excellent visual fidelity on A4 canvas
        backgroundColor: "#ffffff",
        cacheBust: true,
      });

      const pdf = new jsPDF({
        orientation: "landscape",
        unit: "mm",
        format: "a4",
      });

      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = pdf.internal.pageSize.getHeight();

      pdf.addImage(
        imgData,
        "PNG",
        0,
        0,
        pdfWidth,
        pdfHeight,
        undefined,
        "FAST",
      );

      const fileName = `Certificate_${(activeSubmission?.studentName || "Student").replace(/\s+/g, "_")}_${assignment.title.replace(/\s+/g, "_")}.pdf`;
      pdf.save(fileName);
      showToast("Certificate downloaded successfully.", "success");
    } catch (error) {
      console.error("PDF generation failed:", error);
      showToast(
        "Failed to download PDF. Please try again or print instead.",
        "error",
      );
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  // Render Live Grading Simulator
  if (isGradingSimulated) {
    return (
      <div className="max-w-md mx-auto bg-white rounded-3xl border border-gray-100/80 p-12 text-center shadow-md space-y-6 my-12 animate-pulse">
        <div className="w-16 h-16 bg-[#6C1D5F]/15 rounded-full flex items-center justify-center mx-auto">
          <Brain className="w-8 h-8 text-[#6C1D5F] animate-spin" />
        </div>
        <div className="space-y-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#01AC9F]/15 text-[#01AC9F] rounded-full text-[10px] font-mono font-bold uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5" />
            Analyzing Submission
          </span>
          <h3 className="text-xl font-display font-bold text-black">
            Evaluating Lab Responses
          </h3>
          <p className="text-xs text-gray-500 font-sans leading-relaxed">
            Please hold while the LMS grading sandbox compiles your scripting
            configurations, audits network schemas, and checks MCQ selections...
          </p>
        </div>
        <div className="w-full h-1.5 bg-gray-100 rounded-full overflow-hidden">
          <div className="h-full bg-[#6C1D5F] rounded-full animate-progress-bar w-[85%]" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 animate-fade-in" id="assignment-result-sheet">
      {/* Back button */}
      <div className="flex items-center justify-between">
        <button
          onClick={() => navigate("/student/dashboard")}
          className="inline-flex items-center gap-1.5 text-xs font-mono font-bold text-[#6C1D5F] hover:text-[#541449] transition-colors cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
          Back to Student Dashboard
        </button>

        {activeSubmission &&
        activeSubmission.status === "Graded" &&
        activeSubmission.score !== undefined &&
        activeSubmission.percentage !== undefined ? (
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => setIsCertificateOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#6C1D5F] hover:bg-[#541449] text-white text-xs font-semibold rounded-md shadow-2xs transition-all cursor-pointer"
              id="view-certificate-btn"
            >
              <Award className="w-3.5 h-3.5" />
              View Certificate
            </button>
            <button
              onClick={handleDownloadReport}
              className="inline-flex items-center gap-2 px-4 py-2 bg-white hover:bg-gray-50 border border-gray-200 text-[#5A5A5A] hover:text-black text-xs font-semibold rounded-md shadow-2xs transition-all cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download Report
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-3">
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 border border-amber-200 text-amber-800 rounded-lg text-xs font-medium">
              <Award className="w-3.5 h-3.5 text-amber-600 animate-pulse" />
              Certificate will be available after grading.
            </div>
            {activeSubmission && (
              <button
                onClick={handleDownloadReport}
                className="inline-flex items-center gap-2 px-4 py-2 bg-white hover:bg-gray-50 border border-gray-200 text-[#5A5A5A] hover:text-black text-xs font-semibold rounded-md shadow-2xs transition-all cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download Report
              </button>
            )}
          </div>
        )}
      </div>

      {/* Main performance card display */}
      {activeSubmission ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Left Panel: ResultCard + Metadata */}
          <div className="lg:col-span-1 space-y-6">
            <ResultCard
              score={activeSubmission.score || 0}
              totalMarks={assignment.totalMarks}
              rank={assignment.id === "asn-cyber-lab" ? 8 : 3} // realistic rank metrics
              totalParticipants={assignment.id === "asn-cyber-lab" ? 115 : 45}
              status={activeSubmission.status}
              assignmentTitle={assignment.title}
              onActionClick={handleDownloadReport}
              actionText="Export Performance Sheet"
            />

            {/* Evaluation Auditor Info Card */}
            <div className="bg-white rounded-3xl border border-gray-100/80 p-6 shadow-sm space-y-4">
              <h4 className="text-[10px] font-mono text-gray-400 font-extrabold uppercase tracking-wider border-b border-gray-50 pb-2">
                Assessment Metadata
              </h4>

              <div className="space-y-3 text-xs">
                <div className="flex items-center gap-2.5">
                  <User className="w-4 h-4 text-[#6C1D5F]" />
                  <div>
                    <p className="text-[9px] font-mono text-gray-400 font-bold uppercase">
                      Auditor / Grader
                    </p>
                    <p className="font-sans font-semibold text-gray-800">
                      {activeSubmission.gradedBy || "Awaiting Assessor"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <Calendar className="w-4 h-4 text-[#01AC9F]" />
                  <div>
                    <p className="text-[9px] font-mono text-gray-400 font-bold uppercase">
                      Grading Confirmed
                    </p>
                    <p className="font-sans font-semibold text-gray-800">
                      {activeSubmission.gradedAt || "Pending"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <FileText className="w-4 h-4 text-[#FF6200]" />
                  <div>
                    <p className="text-[9px] font-mono text-gray-400 font-bold uppercase">
                      Submitted Timeline
                    </p>
                    <p className="font-sans font-semibold text-gray-800">
                      {activeSubmission.submittedAt}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Panel: Granular Question breakdown list & Instructor feedback */}
          <div className="lg:col-span-2 space-y-6">
            {/* Persisted Teacher Feedback Card */}
            {activeSubmission.graderFeedback && (
              <div className="bg-[#6C1D5F]/5 border border-[#6C1D5F]/15 rounded-3xl p-6 md:p-8 space-y-4">
                <div className="flex items-center gap-2 text-[#6C1D5F]">
                  <MessageSquare className="w-5 h-5" />
                  <h3 className="text-sm font-mono font-extrabold uppercase tracking-wider">
                    Executive Evaluator Feedback
                  </h3>
                </div>
                <div className="text-xs font-sans text-gray-700 leading-relaxed italic bg-white p-4 rounded-2xl border border-gray-100 shadow-3xs">
                  "{activeSubmission.graderFeedback}"
                </div>
              </div>
            )}

            {/* Granular Question List */}
            <div className="bg-white rounded-3xl border border-gray-100 p-6 md:p-8 shadow-sm space-y-6">
              <h3 className="text-lg font-display font-bold text-black border-b border-gray-50 pb-4">
                Challenge Response Breakdown
              </h3>

              <div className="space-y-8 divide-y divide-gray-50">
                {assignment.questions.map((question, index) => {
                  const studentAnswer = activeSubmission.answers.find(
                    (a) => a.questionId === question.id,
                  );

                  // Get the real marks from the submission
                  const pointsAwarded = studentAnswer?.pointsEarned || 0;

                  // For MCQ / Coding, attempt to derive correctness if not graded explicitly,
                  // or just rely on points
                  let isCorrectResponse = pointsAwarded > 0;
                  if (
                    question.type === "MCQ" &&
                    question.mcqDetails?.correctOptionIndex !== undefined
                  ) {
                    isCorrectResponse =
                      studentAnswer?.mcqSelectedIndex ===
                      question.mcqDetails?.correctOptionIndex;
                  } else if (question.type === "Coding") {
                    isCorrectResponse =
                      !!studentAnswer?.codingSubmission?.allTestsPassed;
                  }

                  return (
                    <div
                      key={question.id}
                      className={`pt-6 ${index === 0 ? "pt-0" : ""} space-y-4`}
                    >
                      {/* Question meta */}
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <span className="text-[10px] font-mono text-gray-400 font-bold uppercase tracking-wider">
                            Challenge {index + 1} • {question.type}
                          </span>
                          <h4 className="text-sm font-display font-bold text-black mt-1">
                            {question.title}
                          </h4>
                        </div>
                        <div className="text-right">
                          <span className="font-mono font-bold text-xs">
                            {pointsAwarded}{" "}
                            <span className="text-gray-400">
                              / {question.points} Marks
                            </span>
                          </span>
                        </div>
                      </div>

                      {/* Display prompt text */}
                      <p className="text-xs text-gray-500 bg-gray-50 p-3 rounded-xl border border-gray-100/50 leading-relaxed">
                        {question.prompt}
                      </p>

                      {/* Submitted responses vs Correct keys */}
                      <div className="space-y-3 pt-1">
                        {/* 1. MCQ breakdown */}
                        {question.type === "MCQ" && question.mcqDetails && (
                          <div className="space-y-2">
                            {question.mcqDetails.options.map((opt, oIdx) => {
                              const isStudentSelected =
                                studentAnswer?.mcqSelectedIndex === oIdx;
                              const isCorrectAnswer =
                                question.mcqDetails?.correctOptionIndex ===
                                oIdx;

                              let cardClass =
                                "p-3 rounded-xl border text-xs font-sans flex items-center justify-between ";
                              if (isCorrectAnswer) {
                                cardClass +=
                                  "bg-[#01AC9F]/5 border-[#01AC9F] text-black";
                              } else if (
                                isStudentSelected &&
                                !isCorrectAnswer
                              ) {
                                cardClass +=
                                  "bg-rose-50 border-rose-200 text-black";
                              } else {
                                cardClass +=
                                  "bg-white border-gray-150 text-gray-500";
                              }

                              return (
                                <div key={oIdx} className={cardClass}>
                                  <div className="flex items-center gap-3">
                                    <span
                                      className={`w-6 h-6 rounded-md font-mono text-xs flex items-center justify-center font-bold border ${
                                        isCorrectAnswer
                                          ? "bg-[#01AC9F] text-white border-[#01AC9F]"
                                          : isStudentSelected
                                            ? "bg-rose-500 text-white border-rose-500"
                                            : "bg-gray-50 text-gray-400 border-gray-200"
                                      }`}
                                    >
                                      {String.fromCharCode(65 + oIdx)}
                                    </span>
                                    <span>{opt}</span>
                                  </div>

                                  {isCorrectAnswer && (
                                    <span className="text-[9px] font-mono text-[#01AC9F] font-bold uppercase tracking-wider">
                                      Correct Key
                                    </span>
                                  )}
                                  {isStudentSelected && !isCorrectAnswer && (
                                    <span className="text-[9px] font-mono text-rose-500 font-bold uppercase tracking-wider">
                                      Your Answer
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {/* 2. Coding breakdown */}
                        {question.type === "Coding" &&
                          studentAnswer?.codingSubmission && (
                            <div className="space-y-2.5">
                              <div className="bg-gray-900 rounded-2xl border border-gray-850 p-4 font-mono text-[11px] leading-relaxed text-gray-300">
                                <span className="text-[9px] text-gray-500 block uppercase font-bold tracking-widest border-b border-gray-800 pb-1.5 mb-2">
                                  Submitted Compiler Buffer
                                </span>
                                <pre className="overflow-x-auto whitespace-pre">
                                  {studentAnswer.codingSubmission.code}
                                </pre>
                              </div>
                              {studentAnswer.codingSubmission
                                .allTestsPassed && (
                                <div className="p-3 bg-[#01AC9F]/10 border border-[#01AC9F]/20 rounded-xl text-xs text-[#01AC9F] flex items-center gap-2">
                                  <CheckCircle className="w-4 h-4" />
                                  <span>
                                    All test cases passed successfully.
                                  </span>
                                </div>
                              )}
                            </div>
                          )}

                        {/* 3. Essay breakdown */}
                        {question.type === "Essay" &&
                          studentAnswer?.essayText && (
                            <div className="space-y-2">
                              <div className="bg-white p-4 border border-gray-150 rounded-2xl font-sans text-xs leading-relaxed text-[#5A5A5A] shadow-3xs">
                                <span className="text-[9px] font-mono text-gray-400 block uppercase font-bold tracking-widest mb-1.5">
                                  Your Response Summary
                                </span>
                                <p className="whitespace-pre-wrap">
                                  {studentAnswer.essayText}
                                </p>
                              </div>
                            </div>
                          )}

                        {/* 4. Short Answer breakdown */}
                        {question.type === "ShortAnswer" &&
                          studentAnswer?.shortAnswerText && (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-sans">
                              <div className="p-3 bg-gray-50 rounded-xl border border-gray-100">
                                <span className="text-[9px] font-mono text-gray-400 block uppercase font-bold">
                                  Your Response
                                </span>
                                <p className="font-semibold text-gray-800 mt-1">
                                  {studentAnswer.shortAnswerText}
                                </p>
                              </div>
                            </div>
                          )}

                        {/* 5. File Upload breakdown */}
                        {question.type === "FileUpload" &&
                          studentAnswer?.fileUploadData && (
                            <div className="p-3 bg-white border border-gray-100 rounded-xl flex items-center justify-between gap-4 text-xs shadow-3xs">
                              <div className="flex items-center gap-2.5">
                                <div className="p-2 bg-[#01AC9F]/10 rounded-lg">
                                  <FileText className="w-4 h-4 text-[#01AC9F]" />
                                </div>
                                <div>
                                  <p className="font-bold text-gray-800">
                                    {studentAnswer.fileUploadData.fileName}
                                  </p>
                                  <span className="text-[10px] font-mono text-gray-400">
                                    {studentAnswer.fileUploadData.fileSize} •
                                    Schema Diagram Attached
                                  </span>
                                </div>
                              </div>
                              <button
                                onClick={() =>
                                  window.open(
                                    studentAnswer.fileUploadData?.fileUrl,
                                    "_blank",
                                  )
                                }
                                className="text-xs text-[#6C1D5F] hover:underline font-mono font-bold cursor-pointer"
                              >
                                Download Attached PDF
                              </button>
                            </div>
                          )}
                      </div>
                      {studentAnswer?.teacherFeedback && (
                        <div className="mt-3 p-3 bg-blue-50/50 border border-blue-100 rounded-xl">
                          <span className="text-[9px] font-mono text-blue-600 block uppercase font-bold mb-1">
                            Evaluator Comments
                          </span>
                          <p className="text-xs text-gray-700 leading-relaxed italic">
                            "{studentAnswer.teacherFeedback}"
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="text-center py-20 bg-white rounded-3xl border border-gray-100 p-8 space-y-4">
          <XCircle className="w-12 h-12 text-[#FF6200] mx-auto" />
          <h3 className="text-lg font-display font-bold text-black uppercase">
            No Submission Criteria Registered
          </h3>
          <p className="text-sm text-gray-500">
            The requested result registry shows zero submitted attempts from
            your student profile.
          </p>
          <button
            onClick={() => navigate(`/student/assignment/${assignment.id}`)}
            className="px-5 py-2.5 bg-[#6C1D5F] hover:bg-[#541449] text-white text-xs font-bold rounded-md"
          >
            Attempt Assessment Now
          </button>
        </div>
      )}

      {/* Certificate Modal Overlay */}
      {isCertificateOpen && activeSubmission && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm overflow-y-auto">
          {/* Print Style Injector */}
          <style>{`
            @media print {
              body * {
                visibility: hidden !important;
              }
              #print-certificate-wrapper, #print-certificate-wrapper * {
                visibility: visible !important;
              }
              #print-certificate-wrapper {
                position: fixed !important;
                left: 0 !important;
                top: 0 !important;
                width: 297mm !important;
                height: 210mm !important;
                margin: 0 !important;
                padding: 0 !important;
                border: none !important;
                background: white !important;
                z-index: 9999999 !important;
              }
              #certificate-container {
                width: 297mm !important;
                height: 210mm !important;
                min-width: 297mm !important;
                max-width: 297mm !important;
                margin: 0 !important;
                border: none !important;
                box-shadow: none !important;
                transform: none !important;
              }
              @page {
                size: landscape;
                margin: 0;
              }
            }
          `}</style>

          <div className="relative bg-white rounded-2xl shadow-2xl max-w-[950px] w-full p-6 border border-gray-150">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-gray-100 pb-4 mb-4">
              <div className="flex items-center gap-2 text-[#6C1D5F]">
                <Award className="w-5 h-5 text-[#01AC9F] animate-pulse" />
                <div>
                  <h3 className="font-display font-extrabold text-black uppercase tracking-wider text-xs">
                    Academy of Excellence
                  </h3>
                  <p className="text-[10px] text-gray-400 font-mono mt-0.5">
                    Secure Credential Verification Portal
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsCertificateOpen(false)}
                className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-700 transition-colors cursor-pointer"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            {/* Certificate Template Canvas */}
            <div
              id="print-certificate-wrapper"
              className="overflow-x-auto rounded-lg border border-gray-100 bg-gray-50/50 p-2 flex justify-center"
            >
              <CertificateTemplate
                studentName={activeSubmission.studentName}
                assignmentTitle={
                  activeSubmission.assignmentTitle || assignment.title
                }
                courseTitle={assignment.courseTitle}
                teacherName={assignment.teacherName || "Course Instructor"}
                obtainedMarks={activeSubmission.score || 0}
                totalMarks={
                  activeSubmission.totalMarks || assignment.totalMarks
                }
                percentage={
                  activeSubmission.percentage ||
                  (activeSubmission.score
                    ? (activeSubmission.score / assignment.totalMarks) * 100
                    : 0)
                }
                completionDate={activeSubmission.submittedAt}
                certificateId={activeSubmission.id}
                badgeImage={
                  (activeSubmission.percentage ||
                    (activeSubmission.score
                      ? (activeSubmission.score / assignment.totalMarks) * 100
                      : 0)) >= 90
                    ? "gold"
                    : (activeSubmission.percentage ||
                          (activeSubmission.score
                            ? (activeSubmission.score / assignment.totalMarks) *
                              100
                            : 0)) >= 75
                      ? "silver"
                      : "bronze"
                }
                verificationUrl={`https://verify.xebia.com/${activeSubmission.id}`}
              />
            </div>

            {/* Modal Footer Controls */}
            <div className="flex justify-between items-center mt-5 pt-4 border-t border-gray-100">
              <p className="text-[10px] font-mono text-gray-400">
                CREDENTIAL ID:{" "}
                <span className="font-semibold text-[#6C1D5F]">
                  {activeSubmission.id}
                </span>
              </p>
              <div className="flex gap-3">
                <button
                  onClick={handleDownloadPDF}
                  disabled={isGeneratingPdf}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md shadow-3xs cursor-pointer transition-all ${
                    isGeneratingPdf
                      ? "bg-gray-100 text-gray-400 cursor-not-allowed"
                      : "bg-[#01AC9F] hover:bg-[#008F84] text-white"
                  }`}
                >
                  {isGeneratingPdf ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  {isGeneratingPdf ? "Generating PDF..." : "Download PDF"}
                </button>
                <button
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-white hover:bg-gray-50 border border-gray-200 text-[#5A5A5A] hover:text-black text-xs font-semibold rounded-md shadow-3xs cursor-pointer transition-all"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print Certificate
                </button>
                <button
                  onClick={() => setIsCertificateOpen(false)}
                  className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold rounded-md transition-all cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
export default ResultPage;
