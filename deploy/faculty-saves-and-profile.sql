-- Run once as a database administrator.
-- Add the replacement first so saved rows always have a user foreign key.
ALTER TABLE `research_board`.`Saved_Posting`
    ADD CONSTRAINT `saved_posting_user_fk`
        FOREIGN KEY (`user_id`) REFERENCES `research_board`.`Users` (`user_id`);

ALTER TABLE `research_board`.`Saved_Posting`
    DROP FOREIGN KEY `Saved_Posting_ibfk_1`;

-- Both fields are edited by the authenticated faculty profile endpoint.
GRANT UPDATE (`user_name`, `user_email`)
    ON `research_board`.`Users` TO 'research_app'@'%';
