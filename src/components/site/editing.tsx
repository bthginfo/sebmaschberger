"use client";

// Everything the CMS preview needs at once: the fields for direct editing and every part of a section that the
// public page loads on demand. The admin editors import this file, so the preview renders without loading steps.
import "./editing-fields";
import { registerSectionParts } from "./section-parts";
import { NewsletterSignup } from "./newsletter-signup";
import { AppointmentBooking } from "./appointment-booking";
import { ContactForm } from "./contact-form";
import { ExternalMedia } from "./consent";
import { BlogFeed } from "./blog-feed";
import { HeroComposition } from "./variants/hero-compositions";
import { ProjectIndex, ProjectStage, SceneSequence, ScrollStory, WorkflowDemo } from "./visual-sections";
import { TopicSearch } from "./topic-search";
import { FaceRow } from "./face-row";
import { OpeningStatus } from "./opening-status";
import { FullContentIcon } from "./content-icon-full";

registerSectionParts({
  NewsletterSignup,
  AppointmentBooking,
  ContactForm,
  ExternalMedia,
  BlogFeed,
  HeroComposition,
  ScrollStory,
  SceneSequence,
  WorkflowDemo,
  ProjectStage,
  ProjectIndex,
  TopicSearch,
  FaceRow,
  OpeningStatus,
  FullContentIcon,
});
